import type { HomeAssistant } from "../types";

export interface GoogleEntity {
  entity_id: string;
  traits: string[];
  might_2fa: boolean;
  disable_2fa?: boolean | null;
}

export const fetchCloudGoogleEntities = (callWS: HomeAssistant["callWS"]) =>
  callWS<GoogleEntity[]>({ type: "cloud/google_assistant/entities" });

export const fetchCloudGoogleEntity = (
  callWS: HomeAssistant["callWS"],
  entity_id: string
) =>
  callWS<GoogleEntity>({
    type: "cloud/google_assistant/entities/get",
    entity_id,
  });

export const syncCloudGoogleEntities = (callApi: HomeAssistant["callApi"]) =>
  callApi("POST", "cloud/google_actions/sync");
