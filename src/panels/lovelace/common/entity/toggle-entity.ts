import { STATES_OFF } from "../../../../common/const";
import { computeDomain } from "../../../../common/entity/compute_domain";
import type { HomeAssistant, ServiceCallResponse } from "../../../../types";
import { turnOnOffEntity } from "./turn-on-off-entity";

export const toggleEntity = (
  hass: HomeAssistant,
  entityId: string
): Promise<ServiceCallResponse> => {
  // Let core toggle covers: it stops a moving cover, moves a part-open one
  // away from its last move, and can use the device's own toggle.
  if (computeDomain(entityId) === "cover") {
    return hass.callService("cover", "toggle", { entity_id: entityId });
  }
  const turnOn = STATES_OFF.includes(hass.states[entityId].state);
  return turnOnOffEntity(hass, entityId, turnOn);
};
