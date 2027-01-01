import { getCollection, type Connection } from "home-assistant-js-websocket";
import type { HomeAssistant } from "../../types";
import type { AddonState } from "./addon";
import { supervisorApiWsRequest } from "../supervisor/supervisor";

function setIngressCookie(session: string): string {
  document.cookie = `ingress_session=${session};path=/api/hassio_ingress/;SameSite=Strict${
    location.protocol === "https:" ? ";Secure" : ""
  }`;
  return session;
}

// Every tab shares that one cookie, so also record which session each user put
// there last. Storage can be blocked or full: tabs then keep their own session.
const sessionKey = (userId: string) => `ingressSession-${userId}`;

function storeSession(userId: string, session: string) {
  const key = sessionKey(userId);
  try {
    // An older record must not outlive a failed write, or refreshes follow it
    localStorage.removeItem(key);
    localStorage.setItem(key, session);
  } catch (_err: any) {
    // Nothing to record it in
  }
}

function loadSession(userId: string): string | null {
  try {
    return localStorage.getItem(sessionKey(userId));
  } catch (_err: any) {
    return null;
  }
}

export interface IngressAppInfo {
  name: string;
  slug: string;
  version: string | null;
  state: AddonState | null;
  ingress_url: string | null;
}

export const fetchIngressAppInfo = (
  callWS: HomeAssistant["callWS"],
  slug: string
): Promise<IngressAppInfo> => callWS({ type: "supervisor/ingress/info", slug });

export const createHassioSession = async (
  callWS: HomeAssistant["callWS"],
  slug: string,
  userId: string | undefined
): Promise<string> => {
  const wsResponse: { session: string } = await callWS({
    type: "supervisor/ingress/session",
    slug,
  });
  if (userId) {
    storeSession(userId, wsResponse.session);
  }
  return setIngressCookie(wsResponse.session);
};

export interface IngressPanelInfo {
  title: string;
  icon: string;
}

export type IngressPanelInfoMap = Record<string, IngressPanelInfo>;

export const getIngressPanelInfoCollection = (conn: Connection) =>
  getCollection<IngressPanelInfoMap>(
    conn,
    "_ingressPanelInfo",
    async (conn2) => {
      const result = await supervisorApiWsRequest<{
        panels: IngressPanelInfoMap;
      }>(conn2, { endpoint: "/ingress/panels" });
      return result.panels;
    }
  );

export const validateHassioSession = async (
  callWS: HomeAssistant["callWS"],
  session: string
): Promise<void> => {
  await callWS({ type: "supervisor/ingress/validate_session", session });
};

// Extends the user's newest session, or replaces it with a new one for the app if
// it has expired. Returns the session to keep using. The newest one is in the
// cookie, and the tab that created it may have closed, so every tab keeps it
// alive instead of its own.
export const refreshHassioSession = async (
  callWS: HomeAssistant["callWS"],
  slug: string,
  session: string,
  userId: string | undefined
): Promise<string> => {
  const newest = (userId && loadSession(userId)) || session;
  try {
    await validateHassioSession(callWS, newest);
    return newest;
  } catch (_err: any) {
    return createHassioSession(callWS, slug, userId);
  }
};
