/* eslint-disable @typescript-eslint/triple-slash-reference */

/// <reference path="../types/service-worker.d.ts" />
import type { RouteHandler } from "workbox-core";
import { cacheNames } from "workbox-core";
import { CacheableResponsePlugin } from "workbox-cacheable-response";
import { ExpirationPlugin } from "workbox-expiration";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { registerRoute, setCatchHandler } from "workbox-routing";
import {
  CacheFirst,
  NetworkFirst,
  NetworkOnly,
  StaleWhileRevalidate,
} from "workbox-strategies";
import {
  createNavigationFallbackPlugin,
  noFallBackRegEx,
} from "../util/service-worker-navigation";

// eslint-disable-next-line @typescript-eslint/naming-convention
declare const __WB_MANIFEST__: Parameters<typeof precacheAndRoute>[0];

const NAVIGATION_CACHE = "navigation-cache";
const NAVIGATION_TIMEOUT_SECONDS = 3;
const NAVIGATION_MAX_ENTRIES = 50;
const FILE_CACHE_MAX_ENTRIES = 500;

// Camera / image proxy endpoints that carry credentials in the URL.
// We pre-validate the credential in the service worker so obviously invalid
// requests (signature expired, token missing) never reach the server and
// don't trigger spurious "Login attempt" warnings from http.ban after BFCache
// restore, tab resume, network change, or any other browser-initiated replay
// of a stale `<img>` URL. This only covers subresources: navigation preload
// sends a navigation to core before the worker runs.
const proxyPathRegEx =
  /^\/api\/(camera_proxy_stream|camera_proxy|image_proxy)\//;

// Reject signatures this many ms before their nominal expiry to absorb small
// client/server clock differences. Erring this direction only ever turns a
// would-be valid request into a local 401; we cannot err the other way without
// re-introducing the warnings this filter exists to prevent.
const JWT_EXPIRY_SKEW_MS = 5000;

const base64UrlDecode = (input: string): string => {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return atob(padded);
};

const isJwtExpired = (jwt: string): boolean => {
  try {
    const parts = jwt.split(".");
    if (parts.length !== 3) {
      return false;
    }
    const payload = JSON.parse(base64UrlDecode(parts[1]));
    if (typeof payload.exp !== "number") {
      return false;
    }
    return payload.exp * 1000 < Date.now() + JWT_EXPIRY_SKEW_MS;
  } catch (_err) {
    // If we can't parse the JWT for any reason, defer to the server.
    return false;
  }
};

const handleProxyRequest: RouteHandler = async ({ request, event }) => {
  const req = request as Request;
  const url = new URL(req.url);

  const token = url.searchParams.get("token");
  if (token === "undefined" || token === "null" || token === "") {
    return new Response(null, { status: 401, statusText: "Invalid token" });
  }

  const authSig = url.searchParams.get("authSig");
  if (authSig && isJwtExpired(authSig)) {
    return new Response(null, {
      status: 401,
      statusText: "Signature expired",
    });
  }

  if (req.mode === "navigate" && event instanceof FetchEvent) {
    const preloaded = await event.preloadResponse;
    if (preloaded) {
      return preloaded;
    }
  }
  return fetch(req);
};

// The access token rotates, so keying on the full URL empties the cache every
// rotation. Other params (such as brands' "placeholder") stay in the key.
const ignoreTokenPlugin = {
  cacheKeyWillBeUsed: async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    url.searchParams.delete("token");
    return url.href;
  },
};

const initRouting = () => {
  precacheAndRoute(__WB_MANIFEST__, {
    // Ignore all URL parameters.
    ignoreURLParametersMatching: [/.*/],
  });

  // Cache static content (including translations) on first access. Match on
  // the start of the path: custom integrations serve their own files from
  // paths like /api/<domain>/static/, and those must not be cached forever.
  registerRoute(
    ({ url }) =>
      url.origin === location.origin &&
      /^\/(static|frontend_latest|frontend_es5)\/.+/.test(url.pathname),
    new CacheFirst({ matchOptions: { ignoreSearch: true } })
  );

  // Cache any brand images used for 1 day
  // Brands are proxied via the local API with backend caching.
  registerRoute(
    ({ url, request }) =>
      url.pathname.startsWith("/api/brands/") &&
      request.destination === "image",
    new StaleWhileRevalidate({
      cacheName: "brands",
      plugins: [
        ignoreTokenPlugin,
        // Add 404 so we quickly respond to domains with missing images
        new CacheableResponsePlugin({ statuses: [0, 200, 404] }),
        new ExpirationPlugin({
          maxAgeSeconds: 60 * 60 * 24,
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // A stale token gives a 403, and caching that would pin the failure.
  const cacheableTile = new CacheableResponsePlugin({ statuses: [0, 200] });

  // A couple of dozen, pinned to an upstream release. Kept apart from the
  // tiles so panning cannot evict the fonts every label needs.
  registerRoute(
    ({ url }) => /^\/api\/map_tiles\/(fonts|sprites)\//.test(url.pathname),
    new CacheFirst({
      cacheName: "map-assets",
      plugins: [
        ignoreTokenPlugin,
        cacheableTile,
        new ExpirationPlugin({
          maxAgeSeconds: 60 * 60 * 24 * 30,
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // The working set is a tile pyramid over every zoom visited, so the ceiling
  // is generous; the quota purge is what actually bounds it.
  registerRoute(
    ({ url }) => /^\/api\/map_tiles\/(vector|raster)\//.test(url.pathname),
    new CacheFirst({
      cacheName: "map-tiles",
      plugins: [
        ignoreTokenPlugin,
        cacheableTile,
        new ExpirationPlugin({
          maxEntries: 1000,
          maxAgeSeconds: 60 * 60 * 24 * 7,
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // Every map waits on this before its first tile, so serve it from cache -
  // revalidated behind that, since it is how a moved endpoint arrives.
  registerRoute(
    ({ url }) => url.pathname === "/api/map_tiles/tilejson.json",
    new StaleWhileRevalidate({
      cacheName: "map-tilejson",
      plugins: [
        ignoreTokenPlugin,
        cacheableTile,
        new ExpirationPlugin({
          maxAgeSeconds: 60 * 60 * 24,
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // Short-circuit camera/image proxy requests with an expired signature or a
  // missing/undefined token so they don't hit core and get logged as invalid
  // login attempts. Registered before the generic /api route below so it wins.
  registerRoute(
    ({ url, request }) =>
      proxyPathRegEx.test(url.pathname) && request.method === "GET",
    handleProxyRequest
  );

  // Get api from network.
  registerRoute(/\/(api|auth)\/.*/, new NetworkOnly());

  // Signed URLs (such as media files under /media/ with an authSig) differ on
  // every request, so caching them never produces a hit. With the catch-all
  // route below, a photo slideshow would store one full-size image per slide
  // until the browser's storage quota runs out.
  registerRoute(
    ({ url }) =>
      url.origin === location.origin && url.searchParams.has("authSig"),
    new NetworkOnly()
  );

  // Get manifest and onboarding from network.
  registerRoute(/\/(?:manifest\.json|onboarding\.html)/, new NetworkOnly());

  // A stale index imports deleted bundles, so the cache is only a fallback;
  // keyed by path so query params don't add entries. Only a 200 may replace
  // the cached shell: a proxy redirect is status 0 and would be replayed.
  registerRoute(
    ({ request }) => request.mode === "navigate",
    new NetworkFirst({
      cacheName: NAVIGATION_CACHE,
      networkTimeoutSeconds: NAVIGATION_TIMEOUT_SECONDS,
      plugins: [
        createNavigationFallbackPlugin(NAVIGATION_CACHE),
        new CacheableResponsePlugin({ statuses: [200] }),
        new ExpirationPlugin({
          maxEntries: NAVIGATION_MAX_ENTRIES,
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // For rest of the files (on Home Assistant domain only) try both cache and network.
  // This includes "/states" response and user files from "/local".
  // First access might bring stale data from cache, but a single refresh will bring updated
  // file.
  // Every distinct URL is a new entry, like a /local image with a
  // cache-busting query, so cap the count rather than wait for the quota.
  registerRoute(
    ({ url }) => url.origin === location.origin,
    new StaleWhileRevalidate({
      cacheName: "file-cache",
      plugins: [
        new ExpirationPlugin({
          maxEntries: FILE_CACHE_MAX_ENTRIES,
          maxAgeSeconds: 60 * 60 * 24,
          purgeOnQuotaError: true,
        }),
      ],
    })
  );
};

const initPushNotifications = () => {
  // HTML5 Push Notifications
  function firePushCallback(payload, jwt) {
    // Don't send the JWT in the payload.data
    delete payload.data.jwt;
    // If payload.data is empty then just remove the entire payload.data object.
    if (
      Object.keys(payload.data).length === 0 &&
      payload.data.constructor === Object
    ) {
      delete payload.data;
    }
    fetch("/api/notify.html5/callback", {
      credentials: "same-origin",
      method: "POST",
      headers: new Headers({
        "Content-Type": "application/json",
        Authorization: "Bearer " + jwt,
      }),
      body: JSON.stringify(payload),
    });
  }

  function notificationEventCallback(eventType, event) {
    firePushCallback(
      {
        action: event.action,
        data: event.notification.data,
        tag: event.notification.tag,
        type: eventType,
      },
      event.notification.data.jwt
    );
  }

  self.addEventListener("push", (event) => {
    let data;
    if (event.data) {
      data = event.data.json();
      if (data.dismiss) {
        event.waitUntil(
          self.registration
            .getNotifications({ tag: data.tag })
            .then((notifications) => notifications.forEach((n) => n.close()))
        );
        return;
      }
      event.waitUntil(
        self.registration.showNotification(data.title, data).then((
          /* notification */
        ) => {
          firePushCallback(
            {
              type: "received",
              tag: data.tag,
              data: data.data,
            },
            data.data.jwt
          );
        })
      );
    }
  });

  self.addEventListener("notificationclick", (event) => {
    notificationEventCallback("clicked", event);

    event.notification.close();

    if (
      event.action ||
      !event.notification.data ||
      !event.notification.data.url
    ) {
      return;
    }

    const url = event.notification.data.url;

    if (!url) return;

    event.waitUntil(
      clients
        .matchAll({
          type: "window",
        })
        .then((windowClients) => {
          let i;
          let client;
          for (i = 0; i < windowClients.length; i++) {
            client = windowClients[i];
            if (client.url === url && "focus" in client) {
              return client.focus();
            }
          }
          if (clients.openWindow) {
            return clients.openWindow(url);
          }
          return undefined;
        })
    );
  });

  self.addEventListener("notificationclose", (event) => {
    notificationEventCallback("closed", event);
  });
};

const catchHandler: RouteHandler = async (options) => {
  const dest = (options.request as Request).destination;
  const url = (options.request as Request).url;

  if (dest !== "document" || noFallBackRegEx.test(url)) {
    return Response.error();
  }
  // eslint-disable-next-line no-console
  console.log("Using fallback for:", url);

  return (
    (await caches.match("/", { cacheName: NAVIGATION_CACHE })) ||
    Response.error()
  );
};

self.addEventListener("install", (event) => {
  // Cached indexes import the previous build's bundles.
  event.waitUntil(
    (async () => {
      await Promise.all([
        caches.delete(cacheNames.runtime),
        caches.delete(NAVIGATION_CACHE),
      ]);
      try {
        const cache = await caches.open(NAVIGATION_CACHE);
        await cache.add("/");
      } catch (_err) {
        // Offline or restarting; the first navigation fills it.
      }
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.registration.navigationPreload?.enable(),
      clients.claim(),
    ])
  );
});

self.addEventListener("message", (message) => {
  if (message.data.type === "skipWaiting") {
    self.skipWaiting();
  }
});

cleanupOutdatedCaches();
initRouting();
setCatchHandler(catchHandler);
initPushNotifications();
