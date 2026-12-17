import type { HassServiceTarget } from "home-assistant-js-websocket";
import { ensureArray } from "../common/array/ensure-array";
import { computeDomain } from "../common/entity/compute_domain";
import type { HaDevicePickerDeviceFilterFunc } from "../components/device/ha-device-picker";
import type { PickerComboBoxItem } from "../components/ha-picker-combo-box";
import type { CallWS, HomeAssistant } from "../types";
import type { AreaRegistryEntry } from "./area/area_registry";
import type { FloorComboBoxItem } from "./area_floor_picker";
import type { DevicePickerItem } from "./device/device_picker";
import {
  devicesInEffectiveArea,
  type DeviceRegistryEntry,
} from "./device/device_registry";
import type { HaEntityPickerEntityFilterFunc } from "./entity/entity";
import type { EntityComboBoxItem } from "./entity/entity_picker";
import type { EntityRegistryDisplayEntry } from "./entity/entity_registry";
import type { LabelRegistryEntry } from "./label/label_registry";
import { shareInFlightRequest } from "../common/util/share-in-flight-request";

export const TARGET_SEPARATOR = "________";

export type TargetType = "entity" | "device" | "area" | "label" | "floor";
export type TargetTypeFloorless = Exclude<TargetType, "floor">;

export interface TargetItem {
  type: TargetType;
  id: string;
}

/**
 * A target that can leave things out again. `exclude` has the shape of a
 * target and is subtracted, as a whole, from everything the target resolves to.
 */
export type HassServiceTargetWithExclude = HassServiceTarget & {
  exclude?: HassServiceTarget;
};

export interface SingleHassServiceTarget {
  entity_id?: string;
  device_id?: string;
  area_id?: string;
  floor_id?: string;
  label_id?: string;
}

export interface ExtractFromTargetResult {
  missing_areas: string[];
  missing_devices: string[];
  missing_floors: string[];
  missing_labels: string[];
  referenced_areas: string[];
  referenced_devices: string[];
  referenced_entities: string[];
}

export interface ExtractFromTargetResultReferenced {
  referenced_areas: string[];
  referenced_devices: string[];
  referenced_entities: string[];
}

export const extractFromTarget = async (
  callWS: CallWS,
  target: HassServiceTarget,
  expandGroup = false,
  primaryEntitiesOnly = true
) => {
  const request = {
    type: "extract_from_target" as const,
    target,
    expand_group: expandGroup,
    primary_entities_only: primaryEntitiesOnly,
  };

  return shareInFlightRequest(callWS, JSON.stringify(request), () =>
    callWS<ExtractFromTargetResult>(request)
  );
};

export interface TargetItemEntities extends TargetItem {
  entities: string[];
}

export interface TargetExcludeEffect extends TargetItem {
  removed: TargetItemEntities[];
}

/**
 * An included item with what it resolves to, and the areas and devices it
 * reaches on the way, so the picker's filters can narrow it like its row.
 */
export interface TargetIncludeEntities extends TargetItemEntities {
  referenced_areas: string[];
  referenced_devices: string[];
}

export interface TargetExplanation {
  includes: TargetIncludeEntities[];
  excludes: TargetExcludeEffect[];
}

export const explainTarget = (
  callWS: CallWS,
  target: HassServiceTargetWithExclude,
  expandGroup = true,
  primaryEntitiesOnly = true
) => {
  const request = {
    type: "explain_target" as const,
    target,
    expand_group: expandGroup,
    primary_entities_only: primaryEntitiesOnly,
  };

  return shareInFlightRequest(callWS, JSON.stringify(request), () =>
    callWS<TargetExplanation>(request)
  );
};

/**
 * What each item of an explained target is left with once every exclude is
 * taken out of it, by its `type:id`.
 */
export const targetEntitiesAfterExclude = (
  explanation: TargetExplanation
): Record<string, string[]> => {
  const removed: Record<string, Set<string>> = {};
  explanation.excludes.forEach((exclude) =>
    exclude.removed.forEach(({ type, id, entities }) => {
      const key = `${type}:${id}`;
      removed[key] ??= new Set();
      entities.forEach((entityId) => removed[key].add(entityId));
    })
  );
  return Object.fromEntries(
    explanation.includes.map(({ type, id, entities }) => {
      const key = `${type}:${id}`;
      const out = removed[key];
      return [
        key,
        out ? entities.filter((entityId) => !out.has(entityId)) : entities,
      ];
    })
  );
};

export const getTargetEntityCount = (target?: HassServiceTarget): number => {
  const tempTarget = {
    entity_id: target?.entity_id ? ensureArray(target?.entity_id) : [],
    device_id: target?.device_id ? ensureArray(target?.device_id) : [],
    area_id: target?.area_id ? ensureArray(target?.area_id) : [],
    floor_id: target?.floor_id ? ensureArray(target?.floor_id) : [],
    label_id: target?.label_id ? ensureArray(target?.label_id) : [],
  };

  if (
    tempTarget?.device_id?.length > 0 ||
    tempTarget?.area_id?.length > 0 ||
    tempTarget?.floor_id?.length > 0 ||
    tempTarget?.label_id?.length > 0
  ) {
    // if targeting non entities the number of entities is dynamic
    return Infinity;
  }

  return tempTarget?.entity_id?.length;
};

export const getTriggersForTarget = async (
  callWS: HomeAssistant["callWS"],
  target: HassServiceTarget,
  expandGroup = true
) =>
  callWS<string[]>({
    type: "get_triggers_for_target",
    target,
    expand_group: expandGroup,
  });

export const getConditionsForTarget = async (
  callWS: HomeAssistant["callWS"],
  target: HassServiceTarget,
  expandGroup = true
) =>
  callWS<string[]>({
    type: "get_conditions_for_target",
    target,
    expand_group: expandGroup,
  });

export const getServicesForTarget = async (
  callWS: HomeAssistant["callWS"],
  target: HassServiceTarget,
  expandGroup = true
) =>
  callWS<string[]>({
    type: "get_services_for_target",
    target,
    expand_group: expandGroup,
  });

export const areaMeetsFilter = (
  area: AreaRegistryEntry,
  devices: HomeAssistant["devices"],
  entities: HomeAssistant["entities"],
  deviceFilter?: HaDevicePickerDeviceFilterFunc,
  includeDomains?: string[],
  includeDeviceClasses?: string[],
  states?: HomeAssistant["states"],
  entityFilter?: HaEntityPickerEntityFilterFunc,
  includeSecondary = false
): boolean => {
  const areaDevices = devicesInEffectiveArea(devices, area.area_id);

  if (
    areaDevices.some((device) =>
      deviceMeetsFilter(
        device,
        entities,
        deviceFilter,
        includeDomains,
        includeDeviceClasses,
        states,
        entityFilter,
        includeSecondary
      )
    )
  ) {
    return true;
  }

  const areaEntities = Object.values(entities).filter(
    (entity) => entity.area_id === area.area_id
  );

  if (
    areaEntities.some((entity) =>
      entityRegMeetsFilter(
        entity,
        includeSecondary,
        includeDomains,
        includeDeviceClasses,
        states,
        entityFilter
      )
    )
  ) {
    return true;
  }

  return false;
};

export const deviceMeetsFilter = (
  device: DeviceRegistryEntry,
  entities: HomeAssistant["entities"],
  deviceFilter?: HaDevicePickerDeviceFilterFunc,
  includeDomains?: string[],
  includeDeviceClasses?: string[],
  states?: HomeAssistant["states"],
  entityFilter?: HaEntityPickerEntityFilterFunc,
  includeSecondary = false
): boolean => {
  // Only the device's own entities: child devices are targeted through the
  // device itself (see core's target resolution), not by making a parent match
  // on behalf of a child.
  const devEntities = Object.values(entities).filter(
    (entity) => entity.device_id === device.id
  );

  if (
    !devEntities.some((entity) =>
      entityRegMeetsFilter(
        entity,
        includeSecondary,
        includeDomains,
        includeDeviceClasses,
        states,
        entityFilter
      )
    )
  ) {
    return false;
  }

  if (deviceFilter) {
    return deviceFilter(device);
  }

  return true;
};

export const entityRegMeetsFilter = (
  entity: EntityRegistryDisplayEntry,
  includeSecondary = false,
  includeDomains?: string[],
  includeDeviceClasses?: string[],
  states?: HomeAssistant["states"],
  entityFilter?: HaEntityPickerEntityFilterFunc
): boolean => {
  if (entity.hidden || (entity.entity_category && !includeSecondary)) {
    return false;
  }

  if (
    includeDomains &&
    !includeDomains.includes(computeDomain(entity.entity_id))
  ) {
    return false;
  }
  if (includeDeviceClasses) {
    const stateObj = states?.[entity.entity_id];
    if (!stateObj) {
      return false;
    }
    if (
      !stateObj.attributes.device_class ||
      !includeDeviceClasses!.includes(stateObj.attributes.device_class)
    ) {
      return false;
    }
  }

  if (entityFilter) {
    const stateObj = states?.[entity.entity_id];
    if (!stateObj) {
      return false;
    }
    return entityFilter!(stateObj);
  }
  return true;
};

export const getTargetComboBoxItemType = (
  item:
    | PickerComboBoxItem
    | (FloorComboBoxItem & { last?: boolean | undefined })
    | EntityComboBoxItem
    | DevicePickerItem
) => {
  if (
    (item as FloorComboBoxItem).type === "area" ||
    (item as FloorComboBoxItem).type === "floor"
  ) {
    return (item as FloorComboBoxItem).type;
  }

  if ("domain" in item) {
    return "device";
  }

  if ("stateObj" in item) {
    return "entity";
  }

  if (item.id === "___EMPTY_SEARCH___") {
    return "empty";
  }

  return "label";
};

/** Whether the entity, device, area, floor or label of the target exists. */
export const isExistingTarget = (
  target: SingleHassServiceTarget,
  states: HomeAssistant["states"],
  devices: HomeAssistant["devices"],
  areas: HomeAssistant["areas"],
  floors: HomeAssistant["floors"],
  labels: LabelRegistryEntry[] | undefined
): boolean => {
  if (target.entity_id) {
    return !!states[target.entity_id];
  }
  if (target.device_id) {
    return !!devices[target.device_id];
  }
  if (target.area_id) {
    return !!areas[target.area_id];
  }
  if (target.floor_id) {
    return !!floors[target.floor_id];
  }
  if (target.label_id) {
    return !!labels?.some(({ label_id }) => label_id === target.label_id);
  }
  return false;
};
