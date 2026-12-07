import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { getEntityAreaId } from "../../../../common/entity/context/get_entity_context";
import { escapeRegExp } from "../../../../common/string/escape_regexp";
import {
  matchesListFilter,
  type DataTableFiltersItems,
  type DataTableFiltersValue,
  type DataTableFiltersValues,
} from "../../../../data/data_table_filters";
import type { EntitySources } from "../../../../data/entity/entity_sources";
import type { HomeAssistantRegistries } from "../../../../types";

export const ATTRIBUTE_FILTER = "tools-state-filter-attribute";

export const wildcardRegExp = (filter: string): RegExp =>
  RegExp(escapeRegExp(filter).replace(/\\\*/g, ".*"), "i");

export const attributeFilterText = (
  value: DataTableFiltersValue
): string | undefined =>
  Array.isArray(value) && value[0] ? value[0] : undefined;

export const entityDevice = (
  entityId: string,
  registries: Pick<HomeAssistantRegistries, "entities" | "devices">
) => {
  const entry = registries.entities[entityId];

  return entry?.device_id ? registries.devices[entry.device_id] : undefined;
};

/** Falls back to the device's area, or its parent device's. */
export const entityArea = (
  entityId: string,
  registries: Pick<HomeAssistantRegistries, "entities" | "devices" | "areas">
) => {
  const areaId = getEntityAreaId(
    entityId,
    registries.entities,
    registries.devices
  );

  return areaId ? registries.areas[areaId] : undefined;
};

/**
 * Ignores case and takes `*` as a wildcard: `key` matches an attribute name,
 * and `key:value` a name and its value as JSON.
 */
export const attributeFilterFunc = (
  filter: string
): ((stateObj: HassEntityState) => boolean) => {
  const colonIndex = filter.indexOf(":");
  const withValue = colonIndex !== -1;

  const keyRegExp = wildcardRegExp(
    withValue ? filter.substring(0, colonIndex).trim() : filter
  );

  const valueRegExp = withValue
    ? wildcardRegExp(filter.substring(colonIndex + 1).trim())
    : undefined;

  return (stateObj) =>
    Object.entries(stateObj.attributes).some(
      ([key, value]) =>
        keyRegExp.test(key) &&
        (!valueRegExp ||
          (value !== undefined && valueRegExp.test(JSON.stringify(value))))
    );
};

/**
 * Floors and areas, and devices, send the entities they match as items; the
 * other filters are matched here, as the entities table matches them.
 */
export const filterStates = (
  states: HassEntityStates,
  filters: DataTableFiltersValues,
  filteredItems: DataTableFiltersItems,
  entities: HomeAssistantRegistries["entities"],
  entitySources?: EntitySources
): string[] => {
  const picked = filters["ha-filter-entities"];
  const domains = filters["ha-filter-domains"];
  const integrations = filters["ha-filter-integrations"];
  const attribute = attributeFilterText(filters[ATTRIBUTE_FILTER]);

  const matchesAttribute = attribute
    ? attributeFilterFunc(attribute)
    : undefined;

  const items = Object.values(filteredItems).filter(
    (set): set is Set<string> => !!set
  );

  return Object.values(states)
    .filter((stateObj) => {
      const entityId = stateObj.entity_id;

      if (items.some((set) => !set.has(entityId))) {
        return false;
      }

      if (
        Array.isArray(picked) &&
        picked.length &&
        !picked.includes(entityId)
      ) {
        return false;
      }

      if (
        Array.isArray(domains) &&
        domains.length &&
        !domains.includes(computeDomain(entityId))
      ) {
        return false;
      }

      if (Array.isArray(integrations) && integrations.length) {
        const integration =
          entities[entityId]?.platform ?? entitySources?.[entityId]?.domain;

        if (!integration || !integrations.includes(integration)) {
          return false;
        }
      }

      return (
        matchesListFilter(filters["ha-filter-device-classes"], [
          stateObj.attributes.device_class,
        ]) &&
        matchesListFilter(
          filters["ha-filter-labels"],
          entities[entityId]?.labels
        ) &&
        matchesListFilter(filters["ha-filter-states"], [stateObj.state]) &&
        (!matchesAttribute || matchesAttribute(stateObj))
      );
    })
    .map((stateObj) => stateObj.entity_id)
    .sort();
};
