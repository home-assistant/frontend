import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import { computeAreaName } from "../../../../common/entity/compute_area_name";
import { computeDeviceName } from "../../../../common/entity/compute_device_name";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { getEntityAreaId } from "../../../../common/entity/context/get_entity_context";
import { normalizeSearchText } from "../../../../common/string/normalize-search-text";
import {
  hasFilterSelection,
  listFilterValue,
  matchesListFilter,
  wildcardRegExp,
  type DataTableFiltersValue,
  type DataTableFiltersValues,
  type FloorAreasFilterValue,
} from "../../../../data/data_table_filters";
import type { DeviceRegistryEntry } from "../../../../data/device/device_registry";
import type { EntitySources } from "../../../../data/entity/entity_sources";
import type { LabelRegistryEntry } from "../../../../data/label/label_registry";
import type { HomeAssistantRegistries } from "../../../../types";

export const ATTRIBUTE_FILTER = "tools-state-filter-attribute";

/** A state attribute's value, as parsed from Home Assistant's JSON */
type StateAttributeValue = HassEntityState["attributes"][string];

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

export const entityFloor = (
  entityId: string,
  registries: HomeAssistantRegistries
) => {
  const floorId = entityArea(entityId, registries)?.floor_id;

  return floorId ? registries.floors[floorId] : undefined;
};

/** What the filters and the search read besides the states. */
export interface StatesFilterContext {
  registries: HomeAssistantRegistries;
  entitySources?: EntitySources;
  labels?: Record<string, LabelRegistryEntry>;
  /** The translated name of a domain or integration */
  domainName?: (domain: string) => string;
  /** The entity's name as the table shows it */
  entityName?: (stateObj: HassEntityState) => string;
  /** The translated state */
  stateName?: (stateObj: HassEntityState) => string;
  /** The translated device class, which the entity's domain decides */
  deviceClassName?: (stateObj: HassEntityState) => string | undefined;
  /** The device's name as the Devices filter lists it, unnamed ones too */
  deviceName?: (device: DeviceRegistryEntry) => string | undefined;
}

/**
 * Ignores case and takes `*` as a wildcard, as the original tool did: text
 * matches an attribute name or its value as JSON, and `key:value` a name and
 * its value.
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
    : keyRegExp;

  const matchesValue = (value: StateAttributeValue) =>
    value !== undefined && valueRegExp.test(JSON.stringify(value));

  return (stateObj) =>
    Object.entries(stateObj.attributes).some(([key, value]) =>
      withValue
        ? keyRegExp.test(key) && matchesValue(value)
        : keyRegExp.test(key) || matchesValue(value)
    );
};

const floorAreasValue = (
  value: DataTableFiltersValue
): FloorAreasFilterValue | undefined =>
  value && !Array.isArray(value) ? (value as FloorAreasFilterValue) : undefined;

/**
 * Areas match the entity's own area or its device's, floors the floor of that
 * area, and patterns the area's name. Worked out from the registries, so no
 * lookup is needed.
 */
const matchesFloorAreas = (
  value: DataTableFiltersValue,
  patterns: RegExp[],
  entityId: string,
  registries: HomeAssistantRegistries
): boolean => {
  const filter = floorAreasValue(value);

  if (
    !filter?.areas?.length &&
    !filter?.floors?.length &&
    !filter?.no_area &&
    !patterns.length
  ) {
    return true;
  }

  const area = entityArea(entityId, registries);

  if (!area) {
    return !!filter?.no_area;
  }

  const areaName = computeAreaName(area) ?? "";

  return (
    !!filter?.areas?.includes(area.area_id) ||
    (!!area.floor_id && !!filter?.floors?.includes(area.floor_id)) ||
    patterns.some((regExp) => regExp.test(areaName))
  );
};

type StateCheck = (stateObj: HassEntityState) => boolean;

/**
 * Entities that pass every filter, sorted by entity ID. Only the filters with
 * something picked are checked, so names are only worked out when one needs
 * them; the list is built again on every state change.
 */
export const filterStates = (
  states: HassEntityStates,
  filters: DataTableFiltersValues,
  context: StatesFilterContext
): string[] => {
  const { registries, entitySources, labels } = context;
  const checks: StateCheck[] = [];

  const picked = (key: string) => {
    const value = filters[key];

    return hasFilterSelection(value) ? value : undefined;
  };

  const floorAreas = picked("ha-filter-floor-areas");

  if (floorAreas) {
    const patterns =
      floorAreasValue(floorAreas)?.patterns?.map(wildcardRegExp) ?? [];

    checks.push((stateObj) =>
      matchesFloorAreas(floorAreas, patterns, stateObj.entity_id, registries)
    );
  }

  const devices = picked("ha-filter-devices");

  if (devices) {
    const deviceName = (device: DeviceRegistryEntry | undefined) =>
      device
        ? (context.deviceName?.(device) ?? computeDeviceName(device))
        : undefined;

    checks.push((stateObj) => {
      const device = entityDevice(stateObj.entity_id, registries);

      const parent = device?.parent_device_id
        ? registries.devices[device.parent_device_id]
        : undefined;

      // Picking or matching a device also takes its child devices, as the
      // related search in Core does
      return matchesListFilter(
        devices,
        [device?.id, device?.parent_device_id],
        [deviceName(device), deviceName(parent)]
      );
    });
  }

  const entities = picked("ha-filter-entities");

  if (entities) {
    checks.push((stateObj) =>
      matchesListFilter(
        entities,
        [stateObj.entity_id],
        [stateObj.entity_id, context.entityName?.(stateObj)]
      )
    );
  }

  const domains = picked("ha-filter-domains");

  if (domains) {
    checks.push((stateObj) => {
      const domain = computeDomain(stateObj.entity_id);

      return matchesListFilter(
        domains,
        [domain],
        [domain, context.domainName?.(domain)]
      );
    });
  }

  const integrations = picked("ha-filter-integrations");

  if (integrations) {
    checks.push((stateObj) => {
      const entityId = stateObj.entity_id;

      const integration =
        registries.entities[entityId]?.platform ??
        entitySources?.[entityId]?.domain;

      return matchesListFilter(
        integrations,
        [integration],
        [
          integration,
          integration ? context.domainName?.(integration) : undefined,
        ]
      );
    });
  }

  const deviceClasses = picked("ha-filter-device-classes");

  if (deviceClasses) {
    checks.push((stateObj) =>
      matchesListFilter(
        deviceClasses,
        [stateObj.attributes.device_class],
        [stateObj.attributes.device_class, context.deviceClassName?.(stateObj)]
      )
    );
  }

  const labelFilter = picked("ha-filter-labels");

  if (labelFilter) {
    checks.push((stateObj) => {
      const entry = registries.entities[stateObj.entity_id];

      return matchesListFilter(
        labelFilter,
        entry?.labels,
        entry?.labels.map((labelId) => labels?.[labelId]?.name)
      );
    });
  }

  const stateFilter = picked("ha-filter-states");

  if (stateFilter) {
    checks.push((stateObj) =>
      matchesListFilter(
        stateFilter,
        [stateObj.state],
        [stateObj.state, context.stateName?.(stateObj)]
      )
    );
  }

  const attribute = attributeFilterText(filters[ATTRIBUTE_FILTER]);

  if (attribute) {
    checks.push(attributeFilterFunc(attribute));
  }

  return Object.values(states)
    .filter((stateObj) => checks.every((check) => check(stateObj)))
    .map((stateObj) => stateObj.entity_id)
    .sort();
};

/** Whether any filter has something picked. */
export const hasStatesFilter = (filters: DataTableFiltersValues): boolean =>
  Object.entries(filters).some(([key, value]) =>
    key === "ha-filter-floor-areas"
      ? !!(
          floorAreasValue(value)?.areas?.length ||
          floorAreasValue(value)?.floors?.length ||
          floorAreasValue(value)?.no_area ||
          floorAreasValue(value)?.patterns?.length
        )
      : key === ATTRIBUTE_FILTER
        ? !!attributeFilterText(value)
        : !!(
            listFilterValue(value)?.ids?.length ||
            listFilterValue(value)?.none ||
            listFilterValue(value)?.patterns?.length
          )
  );

const normalize = (text: string) => normalizeSearchText(text.toLowerCase());

const attributeValueText = (value: StateAttributeValue): string =>
  value instanceof Object ? JSON.stringify(value) : String(value);

/**
 * Everything the search box matches for an entity, lowercased and without
 * diacritics: its names, where it is, what it is, its state and its
 * attributes, raw and translated. Each part is on its own line, so neither a
 * word nor a `*` can match across two parts.
 */
export const entitySearchText = (
  stateObj: HassEntityState,
  context: StatesFilterContext & {
    attributeName?: (stateObj: HassEntityState, key: string) => string;
    attributeValue?: (stateObj: HassEntityState, key: string) => string;
  }
): string => {
  const { registries, entitySources, labels } = context;
  const entityId = stateObj.entity_id;
  const entry = registries.entities[entityId];
  const domain = computeDomain(entityId);
  const integration = entry?.platform ?? entitySources?.[entityId]?.domain;
  const device = entityDevice(entityId, registries);
  const area = entityArea(entityId, registries);
  const floor = entityFloor(entityId, registries);

  const parts: (string | undefined)[] = [
    entityId,
    stateObj.attributes.friendly_name,
    entry?.name,
    context.entityName?.(stateObj),
    device ? computeDeviceName(device) : undefined,
    area ? computeAreaName(area) : undefined,
    floor?.name,
    domain,
    context.domainName?.(domain),
    integration,
    integration ? context.domainName?.(integration) : undefined,
    ...(entry?.labels.map((labelId) => labels?.[labelId]?.name) ?? []),
    stateObj.attributes.device_class,
    stateObj.state,
    context.stateName?.(stateObj),
  ];

  for (const [key, value] of Object.entries(stateObj.attributes)) {
    parts.push(
      key,
      context.attributeName?.(stateObj, key),
      attributeValueText(value),
      context.attributeValue?.(stateObj, key)
    );
  }

  return normalize(parts.filter(Boolean).join("\n"));
};

/**
 * The ids whose search text holds every term of the search. Terms can match
 * different lines, and `*` matches anything within a line. There's no fuzzy
 * fallback.
 */
export const searchIds = (
  ids: readonly string[],
  search: string,
  searchText: (entityId: string) => string
): string[] => {
  const terms = normalize(search).trim().split(/\s+/).filter(Boolean);

  if (!terms.length) {
    return [...ids];
  }

  const matchers = terms.map((term) => {
    if (!term.includes("*")) {
      return (text: string) => text.includes(term);
    }

    const regExp = wildcardRegExp(term);

    return (text: string) => regExp.test(text);
  });

  return ids.filter((entityId) => {
    const text = searchText(entityId);

    return matchers.every((matches) => matches(text));
  });
};
