import type { HomeAssistant } from "../../types";

let lastStates: HomeAssistant["states"] | undefined;
let lastEntityIds: string[] = [];

/**
 * Returns the ids of `states`, as the same array for as long as they stay the
 * same, so callers can memoize on it.
 */
export const getEntityIds = (states: HomeAssistant["states"]): string[] => {
  if (states !== lastStates) {
    lastStates = states;
    const entityIds = Object.keys(states);
    if (
      entityIds.length !== lastEntityIds.length ||
      entityIds.some((entityId, i) => entityId !== lastEntityIds[i])
    ) {
      lastEntityIds = entityIds;
    }
  }
  return lastEntityIds;
};
