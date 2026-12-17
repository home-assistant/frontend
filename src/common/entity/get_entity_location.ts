import type {
  HassEntityStates,
  HassEntityState,
} from "home-assistant-js-websocket";
import { computeStateDomain } from "./compute_state_domain";

export interface EntityLocation {
  latitude: number;
  longitude: number;
  gpsAccuracy?: number;
}

export type EntityStatesLookup =
  HassEntityStates | ReadonlyMap<string, HassEntityState>;

const isStatesMap = (
  states: EntityStatesLookup
): states is ReadonlyMap<string, HassEntityState> => states instanceof Map;

const lookupState = (
  states: EntityStatesLookup,
  entityId: string
): HassEntityState | undefined =>
  isStatesMap(states) ? states.get(entityId) : states[entityId];

export const findFirstActiveZone = (
  inZones: readonly string[],
  states: EntityStatesLookup
): HassEntityState | undefined => {
  for (const zoneId of inZones) {
    const zone = lookupState(states, zoneId);
    if (
      zone &&
      !zone.attributes.passive &&
      typeof zone.attributes.latitude === "number" &&
      typeof zone.attributes.longitude === "number"
    ) {
      return zone;
    }
  }
  return undefined;
};

export const getEntityLocation = (
  stateObj: HassEntityState,
  states: EntityStatesLookup
): EntityLocation | undefined => {
  const {
    latitude,
    longitude,
    gps_accuracy: gpsAccuracy,
  } = stateObj.attributes;
  if (typeof latitude === "number" && typeof longitude === "number") {
    return { latitude, longitude, gpsAccuracy };
  }

  if (computeStateDomain(stateObj) !== "person") {
    return undefined;
  }

  const inZones = stateObj.attributes.in_zones;
  if (!Array.isArray(inZones) || inZones.length === 0) {
    return undefined;
  }

  const zone = findFirstActiveZone(inZones, states);
  if (!zone) {
    return undefined;
  }

  return {
    latitude: zone.attributes.latitude,
    longitude: zone.attributes.longitude,
  };
};
