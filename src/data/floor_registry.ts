import type { HomeAssistant } from "../types";
import type { AreaRegistryEntry } from "./area/area_registry";
import type { RegistryEntry } from "./registry";

export { subscribeAreaRegistry } from "./ws-area_registry";

export interface FloorRegistryEntry extends RegistryEntry {
  floor_id: string;
  name: string;
  level: number | null;
  icon: string | null;
  aliases: string[];
}

export type FloorAreaLookup = Record<string, AreaRegistryEntry[]>;

export interface FloorRegistryEntryMutableParams {
  name: string;
  level?: number | null;
  icon?: string | null;
  aliases?: string[];
}

export const createFloorRegistryEntry = (
  callWS: HomeAssistant["callWS"],
  values: FloorRegistryEntryMutableParams
) =>
  callWS<FloorRegistryEntry>({
    type: "config/floor_registry/create",
    ...values,
  });

export const updateFloorRegistryEntry = (
  callWS: HomeAssistant["callWS"],
  floorId: string,
  updates: Partial<FloorRegistryEntryMutableParams>
) =>
  callWS<FloorRegistryEntry>({
    type: "config/floor_registry/update",
    floor_id: floorId,
    ...updates,
  });

export const deleteFloorRegistryEntry = (
  callWS: HomeAssistant["callWS"],
  floorId: string
) =>
  callWS({
    type: "config/floor_registry/delete",
    floor_id: floorId,
  });

export const reorderFloorRegistryEntries = (
  callWS: HomeAssistant["callWS"],
  floorIds: string[]
) =>
  callWS({
    type: "config/floor_registry/reorder",
    floor_ids: floorIds,
  });

export const getFloorAreaLookup = (
  areas: AreaRegistryEntry[]
): FloorAreaLookup => {
  const floorAreaLookup: FloorAreaLookup = {};
  for (const area of areas) {
    if (!area.floor_id) {
      continue;
    }
    if (!(area.floor_id in floorAreaLookup)) {
      floorAreaLookup[area.floor_id] = [];
    }
    floorAreaLookup[area.floor_id].push(area);
  }
  return floorAreaLookup;
};

/** The floors with their areas, and the areas without a floor. */
export const getFloorsWithAreas = (
  areas: AreaRegistryEntry[],
  floors: FloorRegistryEntry[]
) => {
  const lookup = getFloorAreaLookup(areas);
  return {
    floors: floors.map((floor) => ({
      ...floor,
      areas: lookup[floor.floor_id] || [],
    })),
    unassignedAreas: areas.filter(
      (area) => !area.floor_id || !lookup[area.floor_id]
    ),
  };
};

/** The area ids of each floor, by floor id. */
export const getFloorAreaIds = (
  areas: AreaRegistryEntry[],
  floors: FloorRegistryEntry[]
): Record<string, string[]> =>
  Object.fromEntries(
    getFloorsWithAreas(areas, floors).floors.map((floor) => [
      floor.floor_id,
      floor.areas.map((area) => area.area_id),
    ])
  );
