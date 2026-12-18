import type {
  HassEntityStates,
  HassEntityState,
  HassServices,
} from "home-assistant-js-websocket";
import { canToggleDomain } from "./can_toggle_domain";
import { computeStateDomain } from "./compute_state_domain";
import { supportsFeature } from "./supports-feature";
import { SPECIAL_TOGGLE_ACTIONS } from "./get_toggle_action";

export const canToggleState = (
  states: HassEntityStates,
  services: HassServices,
  stateObj: HassEntityState
) => {
  const domain = computeStateDomain(stateObj);

  if (domain === "group") {
    if (
      stateObj.attributes?.entity_id?.some((entity) => {
        const entityStateObj = states[entity];
        if (!entityStateObj) {
          return false;
        }

        const entityDomain = computeStateDomain(entityStateObj);
        return canToggleDomain(services, entityDomain);
      })
    ) {
      return stateObj.state === "on" || stateObj.state === "off";
    }

    return false;
  }

  if (
    domain in SPECIAL_TOGGLE_ACTIONS &&
    SPECIAL_TOGGLE_ACTIONS[domain].feature
  ) {
    return SPECIAL_TOGGLE_ACTIONS[domain].feature.every((f) =>
      supportsFeature(stateObj, f)
    );
  }

  return canToggleDomain(services, domain);
};
