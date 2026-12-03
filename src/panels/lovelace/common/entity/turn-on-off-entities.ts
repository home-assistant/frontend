import type { HassEntityState } from "home-assistant-js-websocket";
import { STATES_OFF } from "../../../../common/const";
import { computeStateDomain } from "../../../../common/entity/compute_state_domain";
import { getToggleAction } from "../../../../common/entity/get_toggle_action";
import type { HomeAssistantApi } from "../../../../types";

export const turnOnOffEntities = (
  callService: HomeAssistantApi["callService"],
  stateObjs: HassEntityState[],
  turnOn = true
): void => {
  const domainsToCall = {};
  stateObjs.forEach((stateObj) => {
    if (STATES_OFF.includes(stateObj.state) === turnOn) {
      const stateDomain = computeStateDomain(stateObj);
      // Entities with non-standard toggle action need separate calls
      const serviceDomain =
        getToggleAction(stateDomain, true) !== "turn_on"
          ? stateDomain
          : "homeassistant";

      if (!(serviceDomain in domainsToCall)) {
        domainsToCall[serviceDomain] = [];
      }
      domainsToCall[serviceDomain].push(stateObj.entity_id);
    }
  });

  Object.keys(domainsToCall).forEach((domain) => {
    const service = getToggleAction(domain, turnOn);

    const entities = domainsToCall[domain];
    callService(domain, service, { entity_id: entities });
  });
};
