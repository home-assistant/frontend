import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import { computeAreaName } from "../../../../common/entity/compute_area_name";
import { computeDeviceName } from "../../../../common/entity/compute_device_name";
import { escapeRegExp } from "../../../../common/string/escape_regexp";
import type {
  HomeAssistantFormatters,
  HomeAssistantRegistries,
} from "../../../../types";

/** The Columns mode filters, one per column. Empty means no filter. */
export interface StateColumnFilters {
  entity?: string;
  state?: string;
  device?: string;
  area?: string;
  attribute?: string;
}

export const STATE_COLUMN_FILTER_KEYS = [
  "entity",
  "state",
  "device",
  "area",
  "attribute",
] as const satisfies readonly (keyof StateColumnFilters)[];

/** A filter that ignores case, with `*` matching anything. */
export const wildcardRegExp = (filter: string): RegExp =>
  RegExp(escapeRegExp(filter).replace(/\\\*/g, ".*"), "i");

export const countColumnFilters = (filters: StateColumnFilters): number =>
  STATE_COLUMN_FILTER_KEYS.filter((key) => filters[key]).length;

/** The device of an entity, from the entity registry. */
export const entityDevice = (
  entityId: string,
  registries: Pick<HomeAssistantRegistries, "entities" | "devices">
) => {
  const entry = registries.entities[entityId];

  return entry?.device_id ? registries.devices[entry.device_id] : undefined;
};

/** The area of an entity, or of its device when the entity has none. */
export const entityArea = (
  entityId: string,
  registries: Pick<HomeAssistantRegistries, "entities" | "devices" | "areas">
) => {
  const areaId =
    registries.entities[entityId]?.area_id ||
    entityDevice(entityId, registries)?.area_id;

  return areaId ? registries.areas[areaId] : undefined;
};

/**
 * The States tool's column filters. Every filter ignores case and takes `*`
 * as a wildcard. Entity matches the entity ID or the name: the entity's own
 * name while the device column shows, otherwise the full name. Attributes
 * match a name with `key`, or a name and its value as JSON with
 * `key:value`. Sorted by entity ID.
 */
export const filterStatesByColumns = (
  states: HassEntityStates,
  filters: StateColumnFilters,
  formatEntityName: HomeAssistantFormatters["formatEntityName"],
  registries: Pick<HomeAssistantRegistries, "entities" | "devices" | "areas">,
  deviceColumnShown: boolean
): HassEntityState[] => {
  const entityFilterRegExp = filters.entity && wildcardRegExp(filters.entity);

  const stateFilterRegExp = filters.state && wildcardRegExp(filters.state);

  const deviceFilterRegExp = filters.device && wildcardRegExp(filters.device);

  const areaFilterRegExp = filters.area && wildcardRegExp(filters.area);

  let keyFilterRegExp: RegExp | undefined;
  let valueFilterRegExp: RegExp | undefined;
  let multiMode = false;

  if (filters.attribute) {
    const colonIndex = filters.attribute.indexOf(":");
    multiMode = colonIndex !== -1;

    const keyFilter = multiMode
      ? filters.attribute.substring(0, colonIndex).trim()
      : filters.attribute;

    const valueFilter = multiMode
      ? filters.attribute.substring(colonIndex + 1).trim()
      : filters.attribute;

    keyFilterRegExp = wildcardRegExp(keyFilter);
    valueFilterRegExp = multiMode
      ? wildcardRegExp(valueFilter)
      : keyFilterRegExp;
  }

  return Object.values(states)
    .filter((value) => {
      if (
        entityFilterRegExp &&
        !entityFilterRegExp.test(value.entity_id) &&
        !entityFilterRegExp.test(
          formatEntityName(
            value,
            deviceColumnShown ? { type: "entity" } : undefined
          )
        )
      ) {
        return false;
      }

      if (stateFilterRegExp && !stateFilterRegExp.test(value.state)) {
        return false;
      }

      if (deviceFilterRegExp) {
        const device = entityDevice(value.entity_id, registries);
        const deviceName = device ? computeDeviceName(device) : undefined;

        if (!deviceName || !deviceFilterRegExp.test(deviceName)) {
          return false;
        }
      }

      if (areaFilterRegExp) {
        const area = entityArea(value.entity_id, registries);
        const areaName = area ? computeAreaName(area) : undefined;

        if (!areaName || !areaFilterRegExp.test(areaName)) {
          return false;
        }
      }

      if (keyFilterRegExp && valueFilterRegExp) {
        for (const [key, attributeValue] of Object.entries(value.attributes)) {
          const match = keyFilterRegExp.test(key);

          if (match && !multiMode) {
            // In single mode a matching name is enough
            return true;
          }

          if (!match && multiMode) {
            continue;
          }

          if (
            attributeValue !== undefined &&
            valueFilterRegExp.test(JSON.stringify(attributeValue))
          ) {
            return true;
          }
        }

        // No attribute matches the name and, with key:value, the value
        return false;
      }

      return true;
    })
    .sort((entityA, entityB) => {
      if (entityA.entity_id < entityB.entity_id) {
        return -1;
      }

      if (entityA.entity_id > entityB.entity_id) {
        return 1;
      }

      return 0;
    });
};
