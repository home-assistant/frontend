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
  slug: string
): Promise<string> => {
  const wsResponse: { session: string } = await callWS({
    type: "supervisor/ingress/session",
    slug,
  });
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

// Extends the session, or replaces it with a new one for the app if it has
// expired. Returns the session to keep using.
// Tabs share the cookie, and the one that wrote it last may have closed, so its
// session expires. A visible tab writes its own back. Hidden tabs don't, so the
// cookie follows the tab in use.
export const refreshHassioSession = async (
  callWS: HomeAssistant["callWS"],
  slug: string,
  session: string
): Promise<string> => {
  try {
    await validateHassioSession(callWS, session);
    if (!document.hidden) {
      setIngressCookie(session);
    }
    return session;
  } catch (_err: any) {
    return createHassioSession(callWS, slug);
  }
};
