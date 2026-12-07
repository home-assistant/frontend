import type { Auth, Connection } from "home-assistant-js-websocket";
import {
  createConnection,
  ERR_INVALID_AUTH,
  ERR_INVALID_AUTH_CALLBACK,
  getAuth,
  subscribeConfig,
  subscribeEntityStates,
  subscribeServices,
} from "home-assistant-js-websocket";
import {
  isImpersonating,
  loadTokens,
  saveTokens,
} from "../common/auth/token_storage";
import { hassUrl } from "../data/auth";
import { isExternal } from "../data/external";
import { closeImpersonation } from "../data/impersonation";
import { fetchConfig } from "../data/lovelace/config/types";
import { fetchResources } from "../data/lovelace/resource";
import { MAIN_WINDOW_NAME } from "../data/main_window";
import {
  getPreloadDashboardUrlPath,
  type WindowWithPreloads,
} from "../data/preloads";
import { getRecorderInfo } from "../data/recorder";
import { subscribeRepairsIssueRegistry } from "../data/repairs";
import { subscribeAreaRegistry } from "../data/ws-area_registry";
import { subscribeDeviceRegistry } from "../data/ws-device_registry";
import { subscribeEntityRegistryDisplay } from "../data/ws-entity_registry_display";
import { subscribeFloorRegistry } from "../data/ws-floor_registry";
import { subscribePanels } from "../data/ws-panels";
import { subscribeThemes } from "../data/ws-themes";
import { subscribeUser } from "../data/ws-user";
import type { ExternalAuth } from "../external_app/external_auth";

window.name = MAIN_WINDOW_NAME;
(window as any).frontendVersion = __VERSION__;

declare global {
  interface Window {
    hassConnection: Promise<{ auth: Auth; conn: Connection }>;
    hassConnectionReady?: (hassConnection: Window["hassConnection"]) => void;
  }
}

const replaceUrlParams = (searchParams: URLSearchParams) => {
  const search = searchParams.toString();
  history.replaceState(
    null,
    "",
    `${location.pathname}${search ? `?${search}` : ""}`
  );
};

const deleteAuthCallbackParams = (searchParams: URLSearchParams) => {
  // https://github.com/home-assistant/home-assistant-js-websocket/blob/master/lib/auth.ts
  // Remove all data from QueryCallbackData type
  searchParams.delete("auth_callback");
  searchParams.delete("code");
  searchParams.delete("state");
  searchParams.delete("storeToken");
};

const clearUrlParams = () => {
  const searchParams = new URLSearchParams(location.search);
  let changed = false;
  // Clear auth data from url if we have been able to establish a connection
  if (location.search.includes("auth_callback=1")) {
    deleteAuthCallbackParams(searchParams);
    changed = true;
  }
  // Remove the cache-busting param added by the stale-index recovery guard in
  // index.html once we have booted successfully, so it doesn't linger in the
  // URL (and stops acting as the guard's one-shot loop marker).
  if (searchParams.has("ha_cache_bust")) {
    searchParams.delete("ha_cache_bust");
    changed = true;
  }
  if (changed) {
    replaceUrlParams(searchParams);
  }
};

const SERVER_CHECK_TIMEOUT = 10_000;

const checkServer = async () => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SERVER_CHECK_TIMEOUT);
  try {
    const response = await fetch(`${hassUrl}/manifest.json`, {
      mode: "no-cors",
      cache: "no-store",
      signal: controller.signal,
    });
    if (response.status >= 500) {
      throw new Error(`Home Assistant responded with ${response.status}`);
    }
  } finally {
    clearTimeout(timeout);
  }
};

// The login page is never cached, so check the server is up before getAuth redirects to it.
const loadTokensOrCheckServer = async () => {
  const tokens = loadTokens();
  if (!tokens || tokens.hassUrl !== hassUrl) {
    await checkServer();
  }
  return tokens;
};

const authOptions = {
  hassUrl,
  limitHassInstance: true,
  saveTokens,
  loadTokens: loadTokensOrCheckServer,
};

const getAuthDroppingStaleCallback = async () => {
  try {
    return await getAuth(authOptions);
  } catch (err: unknown) {
    if (err !== ERR_INVALID_AUTH && err !== ERR_INVALID_AUTH_CALLBACK) {
      throw err;
    }
    // The auth callback in the URL was used or has expired. Drop it so a
    // reload does not replay it, and fall back to stored tokens or a new login.
    const searchParams = new URLSearchParams(location.search);
    deleteAuthCallbackParams(searchParams);
    replaceUrlParams(searchParams);
    return getAuth(authOptions);
  }
};

const authProm = isExternal
  ? () =>
      import("../external_app/external_auth").then(({ createExternalAuth }) =>
        createExternalAuth(hassUrl)
      )
  : getAuthDroppingStaleCallback;

const connProm = async (auth) => {
  try {
    const conn = await createConnection({ auth });
    clearUrlParams();
    return { auth, conn };
  } catch (err: any) {
    if (err !== ERR_INVALID_AUTH) {
      throw err;
    }
    // We can get invalid auth if auth tokens were stored that are no longer valid
    if (isExternal) {
      // Tell the external app to force refresh the access tokens.
      // This should trigger their unauthorized handling.
      await auth.refreshAccessToken(true);
    } else if (isImpersonating()) {
      closeImpersonation();
      throw err;
    } else {
      // Clear stored tokens.
      saveTokens(null);
    }
    auth = await authProm();
    const conn = await createConnection({ auth });
    clearUrlParams();
    return { auth, conn };
  }
};

if (__DEV__ && "performance" in window) {
  // Remove adoptedStyleSheets so style inspector works on shadow DOM.
  // @ts-ignore
  delete Document.prototype.adoptedStyleSheets;
  performance.mark("hass-start");
}
window.hassConnection = (authProm() as Promise<Auth | ExternalAuth>).then(
  connProm
);

// This is set if app was somehow loaded before core.
if (window.hassConnectionReady) {
  window.hassConnectionReady(window.hassConnection);
}

// Start fetching some of the data that we will need.
window.hassConnection.then(({ conn }) => {
  const noop = () => {
    // do nothing
  };
  subscribeEntityStates(conn, noop);
  subscribeEntityRegistryDisplay(conn, noop);
  subscribeDeviceRegistry(conn, noop);
  subscribeAreaRegistry(conn, noop);
  subscribeFloorRegistry(conn, noop);
  subscribeConfig(conn, noop);
  subscribeServices(conn, noop);
  subscribePanels(conn, noop);
  subscribeThemes(conn, noop);
  subscribeUser(conn, noop);
  subscribeRepairsIssueRegistry(conn, noop);

  const preloadWindow = window as WindowWithPreloads;
  preloadWindow.recorderInfoProm = getRecorderInfo(conn);

  // "/" opens the default panel, which is not known yet, so only preload the
  // config when a dashboard is opened directly.
  const dashboardUrlPath = getPreloadDashboardUrlPath(location.pathname);
  if (dashboardUrlPath) {
    preloadWindow.llConfUrlPath = dashboardUrlPath;
    preloadWindow.llConfProm = fetchConfig(conn, dashboardUrlPath, false);
    preloadWindow.llConfProm.catch(() => {
      // Ignore it, it is handled by Lovelace panel.
    });
  }
  if (location.pathname === "/" || location.pathname.startsWith("/lovelace/")) {
    preloadWindow.llResProm = fetchResources(conn);
  }
});
