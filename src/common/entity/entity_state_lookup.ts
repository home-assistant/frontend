import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";

/** A `hass.states` record or the entity states hub's live map. */
export type EntityStatesLookup =
  HassEntityStates | ReadonlyMap<string, HassEntityState>;

const isMap = (
  states: EntityStatesLookup
): states is ReadonlyMap<string, HassEntityState> => states instanceof Map;

export const getEntityState = (
  states: EntityStatesLookup,
  entityId: string
): HassEntityState | undefined =>
  isMap(states)
    ? states.get(entityId)
    : (states[entityId] as HassEntityState | undefined);

export const hasEntityState = (
  states: EntityStatesLookup,
  entityId: string
): boolean => (isMap(states) ? states.has(entityId) : entityId in states);

export const entityStateIds = (states: EntityStatesLookup): Iterable<string> =>
  isMap(states) ? states.keys() : Object.keys(states);

export const entityStateValues = (
  states: EntityStatesLookup
): Iterable<HassEntityState> =>
  isMap(states) ? states.values() : Object.values(states);

export const entityStateEntries = (
  states: EntityStatesLookup
): Iterable<[string, HassEntityState]> =>
  isMap(states) ? states.entries() : Object.entries(states);
