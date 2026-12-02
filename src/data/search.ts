import type { HomeAssistant } from "../types";

export interface RelatedResult {
  area?: string[];
  automation?: string[];
  automation_blueprint?: string[];
  config_entry?: string[];
  device?: string[];
  entity?: string[];
  floor?: string[];
  group?: string[];
  integration?: string[];
  label?: string[];
  person?: string[];
  scene?: string[];
  script?: string[];
  script_blueprint?: string[];
}

export const SearchableDomains = new Set([
  "automation",
  "script",
  "scene",
  "group",
]);

export type ItemType =
  | "area"
  | "automation"
  | "config_entry"
  | "device"
  | "entity"
  | "floor"
  | "group"
  | "integration"
  | "label"
  | "person"
  | "scene"
  | "script"
  | "automation_blueprint"
  | "script_blueprint";

/** The item types search/related_devices finds the devices of */
export type RelatedDevicesItemType = "automation" | "scene" | "script";

export const isRelatedDevicesItemType = (
  type: string | undefined
): type is RelatedDevicesItemType =>
  type === "automation" || type === "scene" || type === "script";

export const findRelated = (
  hass: Pick<HomeAssistant, "callWS">,
  itemType: ItemType,
  itemId: string,
  includeDisabledEntities = false
): Promise<RelatedResult> =>
  hass.callWS<RelatedResult>({
    type: "search/related",
    item_type: itemType,
    item_id: itemId,
    ...(includeDisabledEntities ? { include_disabled_entities: true } : {}),
  });

/**
 * The devices of every automation, scene or script, by entity id, in one call.
 * They're the devices search/related finds for each item, so an item without a
 * device has an empty list.
 */
export const findRelatedDevices = (
  hass: Pick<HomeAssistant, "callWS">,
  itemType: RelatedDevicesItemType,
  includeDisabledEntities = false
): Promise<Record<string, string[]>> =>
  hass.callWS<Record<string, string[]>>({
    type: "search/related_devices",
    item_type: itemType,
    ...(includeDisabledEntities ? { include_disabled_entities: true } : {}),
  });
