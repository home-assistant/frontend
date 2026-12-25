import type { HomeAssistant } from "../types";
import type { EntityRegistryEntry } from "./entity/entity_registry";
import { entityRegistryByEntityId } from "./entity/entity_registry";

export const voiceAssistants = {
  conversation: { domain: "assist_pipeline", name: "Assist" },
  "cloud.alexa": {
    domain: "alexa",
    name: "Amazon Alexa",
  },
  "cloud.google_assistant": {
    domain: "google_assistant",
    name: "Google Home",
  },
} as const;

/**
 * Everything an entity can be shared with: the voice assistants above, which
 * use the expose system, and Apple Home, which shares through the HomeKit
 * integration.
 */
export const sharingPlatforms = {
  ...voiceAssistants,
  homekit: {
    domain: "homekit",
    name: "Apple Home",
  },
} as const;

export type SharingPlatformId = keyof typeof sharingPlatforms;

export interface ExposeEntitySettings {
  conversation?: boolean;
  "cloud.alexa"?: boolean;
  "cloud.google_assistant"?: boolean;
}

export const setExposeNewEntities = (
  callWS: HomeAssistant["callWS"],
  assistant: string,
  expose_new: boolean
) =>
  callWS({
    type: "homeassistant/expose_new_entities/set",
    assistant,
    expose_new,
  });

export const getExposeNewEntities = (
  callWS: HomeAssistant["callWS"],
  assistant: string
) =>
  callWS<{ expose_new: boolean }>({
    type: "homeassistant/expose_new_entities/get",
    assistant,
  });

export const exposeEntities = (
  callWS: HomeAssistant["callWS"],
  assistants: string[],
  entity_ids: string[],
  should_expose: boolean
) =>
  callWS<{ changed_entity_ids: string[] }>({
    type: "homeassistant/expose_entity",
    assistants,
    entity_ids,
    should_expose,
  });

export const listExposedEntities = (callWS: HomeAssistant["callWS"]) =>
  callWS<{ exposed_entities: Record<string, ExposeEntitySettings> }>({
    type: "homeassistant/expose_entity/list",
  });

export const getEntityVoiceAssistantsIds = (
  entityRegistry: EntityRegistryEntry[],
  entityId: string
) => {
  const entity = entityRegistryByEntityId(entityRegistry)[entityId];
  return Object.keys(voiceAssistants).filter(
    (vaKey) => entity?.options?.[vaKey]?.should_expose
  );
};
