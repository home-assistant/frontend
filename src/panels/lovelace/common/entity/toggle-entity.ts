import { STATES_OFF } from "../../../../common/const";
import { computeDomain } from "../../../../common/entity/compute_domain";
import type { HomeAssistant, ServiceCallResponse } from "../../../../types";
import { turnOnOffEntity } from "./turn-on-off-entity";

export const toggleEntity = (
  hass: HomeAssistant,
  entityId: string
): Promise<ServiceCallResponse> => {
  const domain = computeDomain(entityId);
  // Core owns what toggle means: covers and valves, for example, stop while
  // moving and otherwise reverse their last move.
  if (hass.services[domain]?.toggle) {
    return hass.callService(domain, "toggle", { entity_id: entityId });
  }
  const turnOn = STATES_OFF.includes(hass.states[entityId].state);
  return turnOnOffEntity(hass.callService, entityId, turnOn);
};
