import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import type { HomeAssistant } from "../types";
import { UNAVAILABLE } from "./entity/entity";

export type VacuumEntityState =
  | "on"
  | "off"
  | "cleaning"
  | "docked"
  | "idle"
  | "paused"
  | "returning"
  | "error";

export enum VacuumEntityFeature {
  TURN_ON = 1,
  TURN_OFF = 2,
  PAUSE = 4,
  STOP = 8,
  RETURN_HOME = 16,
  FAN_SPEED = 32,
  STATUS = 128,
  SEND_COMMAND = 256,
  LOCATE = 512,
  CLEAN_SPOT = 1024,
  MAP = 2048,
  STATE = 4096,
  START = 8192,
  CLEAN_AREA = 16384,
}

interface VacuumEntityAttributes extends HassEntityStateAttributeBase {
  fan_speed?: string;
  fan_speed_list?: string[];
  [key: string]: any;
}

export interface VacuumEntity extends HassEntityStateBase {
  attributes: VacuumEntityAttributes;
}

export function isCleaning(stateObj: VacuumEntity): boolean {
  return ["cleaning", "on"].includes(stateObj.state);
}

export function canStart(stateObj: VacuumEntity): boolean {
  if (stateObj.state === UNAVAILABLE) {
    return false;
  }
  return !isCleaning(stateObj);
}

export function canStop(stateObj: VacuumEntity): boolean {
  return !["docked", "off", "idle"].includes(stateObj.state);
}

export function canReturnHome(stateObj: VacuumEntity): boolean {
  if (stateObj.state === UNAVAILABLE) {
    return false;
  }
  return stateObj.state !== "returning";
}

export interface Segment {
  id: string;
  name: string;
  group: string | null;
}

export const getVacuumSegments = (
  callWS: HomeAssistant["callWS"],
  entity_id: string
): Promise<{ segments: Segment[] }> =>
  callWS({
    type: "vacuum/get_segments",
    entity_id,
  });
