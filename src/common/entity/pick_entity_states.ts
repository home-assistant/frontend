import type { HassEntityStates } from "home-assistant-js-websocket";
import type { EntityStatesHub } from "../../state/entity-states-hub";

export const pickEntityStates = (
  hub: EntityStatesHub | undefined,
  entityIds: Iterable<string>
): HassEntityStates => {
  const states: HassEntityStates = {};
  if (!hub) {
    return states;
  }
  for (const entityId of entityIds) {
    const stateObj = hub.get(entityId);
    if (stateObj) {
      states[entityId] = stateObj;
    }
  }
  return states;
};
