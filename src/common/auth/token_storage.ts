import type { AuthData } from "home-assistant-js-websocket";
import { extractSearchParam } from "../url/search-params";
import { hassUrl } from "../../data/auth";

declare global {
  interface Window {
    __tokenCache: {
      // undefined: we haven't loaded yet
      // null: none stored
      tokens?: AuthData | null;
      writeEnabled?: boolean;
    };
  }
}

export const IMPERSONATION_KEY = "hassImpersonation";

export const isImpersonating = () => {
  try {
    return window.sessionStorage.getItem(IMPERSONATION_KEY) !== null;
  } catch (_err: any) {
    return false;
  }
};

// An impersonation window keeps its browser storage to itself.
if (isImpersonating()) {
  Object.defineProperty(window, "localStorage", {
    value: window.sessionStorage,
  });
}

// So that core.js and main app hit same shared object.
let tokenCache = window.__tokenCache;
if (!tokenCache) {
  tokenCache = window.__tokenCache = {
    tokens: undefined,
    writeEnabled: undefined,
  };
}

export function askWrite() {
  return (
    tokenCache.tokens !== undefined && tokenCache.writeEnabled === undefined
  );
}

export function saveTokens(tokens: AuthData | null) {
  tokenCache.tokens = tokens;

  if (
    !tokenCache.writeEnabled &&
    (extractSearchParam("storeToken") === "true" ||
      hassUrl !== `${location.protocol}//${location.host}`)
  ) {
    tokenCache.writeEnabled = true;
  }

  if (tokenCache.writeEnabled) {
    try {
      window.localStorage.setItem("hassTokens", JSON.stringify(tokens));
    } catch (err: any) {
      // write failed, ignore it. Happens if storage is full or private mode.
      // eslint-disable-next-line no-console
      console.warn(
        "Failed to store tokens; Are you in private mode or is your storage full?"
      );
      // eslint-disable-next-line no-console
      console.error("Error storing tokens:", err);
    }
  }
}

export function enableWrite() {
  tokenCache.writeEnabled = true;
  if (tokenCache.tokens) {
    saveTokens(tokenCache.tokens);
  }
}

export function loadTokens() {
  if (tokenCache.tokens === undefined) {
    try {
      const tokens = window.localStorage.getItem("hassTokens");
      if (tokens) {
        tokenCache.tokens = JSON.parse(tokens);
        tokenCache.writeEnabled = true;
      } else {
        tokenCache.tokens = null;
      }
    } catch (_err: any) {
      tokenCache.tokens = null;
    }
  }
  return tokenCache.tokens;
}
