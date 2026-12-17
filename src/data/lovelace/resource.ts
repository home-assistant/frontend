import type { Connection } from "home-assistant-js-websocket";
import type { HomeAssistant } from "../../types";

export interface LovelaceInfo {
  resource_mode: "yaml" | "storage";
}

export interface LovelaceResource {
  id: string;
  type: "css" | "js" | "module" | "html";
  url: string;
}

export interface LovelaceResourcesMutableParams {
  res_type: LovelaceResource["type"];
  url: string;
}

export const fetchResources = (conn: Connection): Promise<LovelaceResource[]> =>
  conn.sendMessagePromise({
    type: "lovelace/resources",
  });

export const createResource = (
  callWS: HomeAssistant["callWS"],
  values: LovelaceResourcesMutableParams
) =>
  callWS<LovelaceResource>({
    type: "lovelace/resources/create",
    ...values,
  });

export const updateResource = (
  callWS: HomeAssistant["callWS"],
  id: string,
  updates: Partial<LovelaceResourcesMutableParams>
) =>
  callWS<LovelaceResource>({
    type: "lovelace/resources/update",
    resource_id: id,
    ...updates,
  });

export const deleteResource = (callWS: HomeAssistant["callWS"], id: string) =>
  callWS({
    type: "lovelace/resources/delete",
    resource_id: id,
  });

export const fetchLovelaceInfo = (
  callWS: HomeAssistant["callWS"]
): Promise<LovelaceInfo> =>
  callWS({
    type: "lovelace/info",
  });
