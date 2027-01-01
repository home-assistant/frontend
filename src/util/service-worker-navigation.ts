import type { WorkboxPlugin } from "workbox-core";

export const noFallBackRegEx =
  /\/(api|static|auth|frontend_latest|frontend_es5|local)\/.*/;

// Bypass the service worker completely (no event.respondWith): relaying via
// fetch() ties transfers to the worker lifecycle, causing Firefox to abort
// long downloads and streams at its 30s idle timeout, and signed URLs
// (authSig) are unique per request so catching them would fill Cache Storage.
const bypassPathRegEx =
  /^\/(?:api|auth)\/|\/(?:manifest\.json|onboarding\.html)(?:$|\/)/;

export const shouldBypassServiceWorker = (url: URL): boolean =>
  bypassPathRegEx.test(url.pathname) || url.searchParams.has("authSig");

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

const isJwtExpired = (jwt: string, now = Date.now()): boolean => {
  try {
    const parts = jwt.split(".");
    if (parts.length !== 3) {
      return false;
    }
    const payload = JSON.parse(base64UrlDecode(parts[1]));
    if (typeof payload.exp !== "number") {
      return false;
    }
    return payload.exp * 1000 < now + JWT_EXPIRY_SKEW_MS;
  } catch (_err) {
    // If we can't parse the JWT for any reason, defer to the server.
    return false;
  }
};

export const getInvalidProxyCredentialReason = (
  url: URL,
  now = Date.now()
): string | null => {
  if (!proxyPathRegEx.test(url.pathname)) {
    return null;
  }

  const token = url.searchParams.get("token");
  if (token === "undefined" || token === "null" || token === "") {
    return "Invalid token";
  }

  const authSig = url.searchParams.get("authSig");
  if (authSig && isJwtExpired(authSig, now)) {
    return "Signature expired";
  }

  return null;
};

export const navigationCacheKey = (request: Request) => {
  const url = new URL(request.url);
  url.search = "";
  url.hash = "";
  return url.href;
};

const rootCacheKey = (request: Request) => new URL("/", request.url).href;

// Core 404s panel paths until their integration loads and proxies 5xx during
// a restart; serve the cached shell so the app reconnects. Runs on preloaded
// responses too. A 404 for a /local/ file is real and passes through.
// Install seeds only the root, so a deep link that 404s, times out or fails
// before it was ever cached falls back to that shell.
export const createNavigationFallbackPlugin = (
  cacheName: string
): WorkboxPlugin => ({
  cacheKeyWillBeUsed: async ({ request }) => navigationCacheKey(request),
  cachedResponseWillBeUsed: async ({ request, cachedResponse }) => {
    if (cachedResponse || noFallBackRegEx.test(request.url)) {
      return cachedResponse;
    }
    return caches.match(rootCacheKey(request), { cacheName });
  },
  handlerWillRespond: async ({ request, response }) => {
    const noFallback = noFallBackRegEx.test(request.url);
    if (response.status < 500 && (response.status !== 404 || noFallback)) {
      return response;
    }
    const cached = await caches.match(navigationCacheKey(request), {
      cacheName,
    });
    if (cached || noFallback) {
      return cached ?? response;
    }
    return (
      (await caches.match(rootCacheKey(request), { cacheName })) ?? response
    );
  },
});
