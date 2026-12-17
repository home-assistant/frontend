import { waitForMs } from "../common/util/wait";
import type { HomeAssistant } from "../types";

export interface BrandsOptions {
  domain: string;
  type: "icon" | "logo" | "icon@2x" | "logo@2x";
  darkOptimized?: boolean;
}

export interface HardwareBrandsOptions {
  category: string;
  model?: string;
  manufacturer: string;
  darkOptimized?: boolean;
}

let _brandsAccessToken: string | undefined;
let _brandsRefreshInterval: ReturnType<typeof setInterval> | undefined;
const _brandsAccessTokenListeners = new Set<
  (token: string | undefined) => void
>();

// Token refreshes every 30 minutes and is valid for 1 hour.
// Re-fetch every 30 minutes to always have a valid token.
const TOKEN_REFRESH_MS = 30 * 60 * 1000;

// Delays before each attempt. The first attempt fires immediately; subsequent
// ones back off to ride through the window after a Home Assistant restart
// where the WebSocket server accepts connections but the brands integration
// hasn't registered its WS handler yet. On older backends without the command,
// every attempt fails and we give up.
const FETCH_DELAYS_MS = [0, 500, 1000, 2000, 5000, 10000, 15000];

// Returns true if the cached token changed as a result of this call, so
// callers can decide whether they need to trigger a re-render.
export const fetchAndScheduleBrandsAccessToken = async (
  callWS: HomeAssistant["callWS"]
): Promise<boolean> => {
  const previousToken = _brandsAccessToken;
  /* eslint-disable no-await-in-loop -- retries are intentionally sequential */
  for (const delay of FETCH_DELAYS_MS) {
    if (delay) {
      await waitForMs(delay);
    }
    try {
      await fetchBrandsAccessToken(callWS);
      scheduleBrandsTokenRefresh(callWS);
      return _brandsAccessToken !== previousToken;
    } catch {
      // try next delay
    }
  }
  /* eslint-enable no-await-in-loop */
  return false;
};

export const fetchBrandsAccessToken = async (
  callWS: HomeAssistant["callWS"]
): Promise<void> => {
  const result = await callWS<{ token: string }>({
    type: "brands/access_token",
  });
  if (result.token === _brandsAccessToken) {
    return;
  }
  _brandsAccessToken = result.token;
  _brandsAccessTokenListeners.forEach((listener) => listener(result.token));
};

// Calls the listener with the current token and again whenever it changes, so
// brand images can re-render with a loadable URL (see brandsAccessTokenContext).
export const subscribeBrandsAccessToken = (
  listener: (token: string | undefined) => void
): (() => void) => {
  _brandsAccessTokenListeners.add(listener);
  listener(_brandsAccessToken);
  return () => {
    _brandsAccessTokenListeners.delete(listener);
  };
};

export const scheduleBrandsTokenRefresh = (
  callWS: HomeAssistant["callWS"]
): void => {
  clearBrandsTokenRefresh();
  _brandsRefreshInterval = setInterval(() => {
    fetchBrandsAccessToken(callWS).catch(() => {
      // Ignore failures; older backends may not support this command
    });
  }, TOKEN_REFRESH_MS);
};

export const clearBrandsTokenRefresh = (): void => {
  if (_brandsRefreshInterval) {
    clearInterval(_brandsRefreshInterval);
    _brandsRefreshInterval = undefined;
  }
};

const integrationBrandsUrl = (
  category: "integration" | "marketplace",
  options: BrandsOptions,
  hassUrl?: string
): string => {
  const image = `${options.domain}/${
    options.darkOptimized ? "dark_" : ""
  }${options.type}.png`;

  // In the demo there is no backend to serve the token-gated brands API, so
  // load the images straight from the public brands CDN instead.
  if (__DEMO__) {
    return `https://brands.home-assistant.io/${image}`;
  }

  // The brands API requires a token; without one the request 401s. Return an
  // empty src so no request fires until the token is available. Components
  // re-render once the token arrives (see connection-mixin and
  // brandsAccessTokenContext) and recompute this.
  if (!_brandsAccessToken) {
    return "";
  }
  hassUrl = hassUrl ?? location.origin;

  const url = new URL(`/api/brands/${category}/${image}`, hassUrl);
  url.searchParams.set("token", _brandsAccessToken);
  return url.toString();
};

export const brandsUrl = (options: BrandsOptions, hassUrl?: string): string =>
  integrationBrandsUrl("integration", options, hassUrl);

// Like brandsUrl, but also finds the images an integration ships itself
// before it is installed
export const marketplaceBrandsUrl = (
  options: BrandsOptions,
  hassUrl?: string
): string => integrationBrandsUrl("marketplace", options, hassUrl);

export const hardwareBrandsUrl = (
  options: HardwareBrandsOptions,
  hassUrl?: string
): string => {
  // In the demo, load hardware images from the public brands CDN (see brandsUrl).
  if (__DEMO__) {
    return `https://brands.home-assistant.io/hardware/${options.category}/${
      options.darkOptimized ? "dark_" : ""
    }${options.manufacturer}${options.model ? `_${options.model}` : ""}.png`;
  }

  // See brandsUrl: wait for the token before producing a loadable URL.
  if (!_brandsAccessToken) {
    return "";
  }
  hassUrl = hassUrl ?? location.origin;
  const base = `/api/brands/hardware/${options.category}/${
    options.darkOptimized ? "dark_" : ""
  }${options.manufacturer}${options.model ? `_${options.model}` : ""}.png`;

  const url = new URL(base, hassUrl);
  url.searchParams.set("token", _brandsAccessToken);
  return url.toString();
};

export const addBrandsAuth = (url: string, hassUrl?: string): string => {
  hassUrl = hassUrl ?? location.origin;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url, hassUrl);
  } catch {
    return url;
  }

  // Non-brands URLs (e.g. CDN brands.home-assistant.io or camera proxies) are
  // returned unchanged; they don't use the brands token.
  if (!parsedUrl.pathname.startsWith("/api/brands/")) {
    return url;
  }

  // Brands API request without a token would 401; return an empty src so it
  // doesn't fire until the token is available.
  if (!_brandsAccessToken) {
    return "";
  }

  parsedUrl.searchParams.set("token", _brandsAccessToken);
  return parsedUrl.toString();
};

export const extractDomainFromBrandUrl = (url: string): string => {
  // Handle both new local API paths (/api/brands/integration/{domain}/...)
  // and legacy CDN URLs (https://brands.home-assistant.io/_/{domain}/...)
  const parsed = new URL(url, location.origin);
  if (parsed.pathname.startsWith("/api/brands/")) {
    // /api/brands/integration/{domain}/... -> ["" ,"api", "brands", "integration", "{domain}", ...]
    return parsed.pathname.split("/")[4];
  }
  // https://brands.home-assistant.io/_/{domain}/... -> ["", "_", "{domain}", ...]
  const segments = parsed.pathname.split("/").filter((s) => s.length > 0);
  const underscoreIdx = segments.indexOf("_");
  if (underscoreIdx !== -1 && underscoreIdx + 1 < segments.length) {
    return segments[underscoreIdx + 1];
  }
  return segments[1] ?? "";
};

export const isBrandUrl = (thumbnail: string | ""): boolean => {
  try {
    const url = new URL(thumbnail, location.origin);
    return (
      url.pathname.startsWith("/api/brands/") ||
      thumbnail.startsWith("https://brands.home-assistant.io/")
    );
  } catch {
    return false;
  }
};

// Point a brand image URL at its dark-optimized variant, e.g.
// /api/brands/integration/{domain}/icon.png -> .../dark_icon.png. Everything
// else in the URL (host, category, query such as the token) is kept. Both the
// brands API and the CDN fall back to the light image when a brand has no dark
// variant. Non-brand URLs and URLs that are already dark are returned unchanged.
export const darkBrandUrl = (url: string): string =>
  isBrandUrl(url)
    ? url.replace(/\/(icon|logo)(@2x)?\.png(?=$|[?#])/, "/dark_$1$2.png")
    : url;
