import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import {
  array,
  nonempty,
  object,
  optional,
  refine,
  string,
  union,
} from "superstruct";
import { ensureArray } from "../../common/array/ensure-array";
import { isValidEntityId } from "../../common/entity/valid_entity_id";

export interface EntityStateContent {
  entity: string;
  attribute?: string;
}

export type StateContentItem = string | EntityStateContent;
export type StateContent = StateContentItem | StateContentItem[];

const entityStateContentStruct = object({
  entity: refine(string(), "entity_id", isValidEntityId),
  attribute: optional(nonempty(string())),
});

export const stateContentStruct = union([
  string(),
  entityStateContentStruct,
  array(union([string(), entityStateContentStruct])),
]);

export const getStateContentEntities = (
  content: StateContent | undefined,
  states: HassEntityStates | undefined
): HassEntityStates => {
  const entities: HassEntityStates = {};
  for (const item of ensureArray(content) ?? []) {
    if (typeof item !== "string" && states?.[item.entity]) {
      entities[item.entity] = states[item.entity];
    }
  }
  return entities;
};

export const resolveStateContent = (
  item: StateContentItem,
  stateObj: HassEntityState,
  states: HassEntityStates | undefined
): { stateObj: HassEntityState | undefined; content: string } =>
  typeof item === "string"
    ? { stateObj, content: item }
    : { stateObj: states?.[item.entity], content: item.attribute ?? "state" };
