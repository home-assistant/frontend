import type { HassEntityState } from "home-assistant-js-websocket";

export const hasLocation = (stateObj: HassEntityState) =>
  "latitude" in stateObj.attributes && "longitude" in stateObj.attributes;
