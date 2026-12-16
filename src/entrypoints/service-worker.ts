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
  StaleWhileRevalidate,
} from "workbox-strategies";
import {
  createNavigationFallbackPlugin,
  getInvalidProxyCredentialReason,
  noFallBackRegEx,
  shouldBypassServiceWorker,
} from "../util/service-worker-navigation";

// eslint-disable-next-line @typescript-eslint/naming-convention
declare const __WB_MANIFEST__: Parameters<typeof precacheAndRoute>[0];

const NAVIGATION_CACHE = "navigation-cache";
const NAVIGATION_TIMEOUT_SECONDS = 3;
const NAVIGATION_MAX_ENTRIES = 50;
const FILE_CACHE_MAX_ENTRIES = 500;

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
  // login attempts. Only match invalid credentials so valid streams (such as
  // MJPEG camera_proxy_stream) bypass event.respondWith() completely.
  registerRoute(
    ({ url, request, sameOrigin }) => {
      if (!sameOrigin || request.method !== "GET") {
        return false;
      }
      const reason = getInvalidProxyCredentialReason(url);
      return reason ? { reason } : false;
    },
    async ({ params }) =>
      new Response(null, {
        status: 401,
        statusText: (params as { reason: string }).reason,
      })
  );

  // API, auth, signed URLs (e.g. /media/ with authSig), manifest.json, and
  // onboarding.html are excluded from the catch-all routes below instead of
  // using NetworkOnly so Workbox never calls event.respondWith() for them.
  // Otherwise Firefox aborts long downloads/streams after its 30s SW idle
  // timeout, and signed URLs would fill Cache Storage if caught below.

  // A stale index imports deleted bundles, so the cache is only a fallback;
  // keyed by path so query params don't add entries. Only a 200 may replace
  // the cached shell: a proxy redirect is status 0 and would be replayed.
  registerRoute(
    ({ url, request }) =>
      request.mode === "navigate" && !shouldBypassServiceWorker(url),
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
    ({ url }) =>
      url.origin === location.origin && !shouldBypassServiceWorker(url),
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
        self.registration.active
          ? self.registration.navigationPreload
              ?.disable()
              .catch(() => undefined)
          : undefined,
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
      // Disable navigation preload so bypassed navigations (such as backup
      // downloads or auth flows) don't fire a discarded preload GET before the
      // browser falls back to a second native GET without respondWith().
      self.registration.navigationPreload?.disable(),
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
