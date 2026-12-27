import type { HassEntityState } from "home-assistant-js-websocket";
import { computeDomain } from "./compute_domain";

export const computeStateDomain = (stateObj: HassEntityState) =>
  computeDomain(stateObj.entity_id);
