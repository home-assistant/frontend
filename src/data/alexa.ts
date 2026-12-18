import type { HomeAssistant } from "../types";

export interface AlexaEntity {
  entity_id: string;
  display_categories: string[] | null;
  interfaces: string[];
}

export const fetchCloudAlexaEntities = (callWS: HomeAssistant["callWS"]) =>
  callWS<AlexaEntity[]>({ type: "cloud/alexa/entities" });

export const fetchCloudAlexaEntity = (
  callWS: HomeAssistant["callWS"],
  entity_id: string
) =>
  callWS<undefined>({
    type: "cloud/alexa/entities/get",
    entity_id,
  });

export const syncCloudAlexaEntities = (callWS: HomeAssistant["callWS"]) =>
  callWS({ type: "cloud/alexa/sync" });
