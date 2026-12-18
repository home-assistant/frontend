import type { EntityStatesLookup } from "./entity_state_lookup";
import { entityStateIds } from "./entity_state_lookup";

let lastStates: EntityStatesLookup | undefined;
let lastEntityIds: string[] = [];

/**
 * Returns the ids of `states`, as the same array for as long as they stay the
 * same, so callers can memoize on it. A map is changed in place, so its keys
 * are read again on every call.
 */
export const getEntityIds = (states: EntityStatesLookup): string[] => {
  if (states !== lastStates || states instanceof Map) {
    lastStates = states;
    const entityIds = [...entityStateIds(states)];
    if (
      entityIds.length !== lastEntityIds.length ||
      entityIds.some((entityId, i) => entityId !== lastEntityIds[i])
    ) {
      lastEntityIds = entityIds;
    }
  }
  return lastEntityIds;
};
