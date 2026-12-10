import {
  array,
  enums,
  literal,
  object,
  optional,
  string,
  union,
} from "superstruct";
import { ENTITY_CONTENT_STATE_VARIANTS } from "../../../../common/entity/entity_content";
import { ENTITY_NAME_TYPES } from "../../../../common/entity/entity_name_config";

const entityContentItemStruct = union([
  object({
    type: literal("name"),
    name: enums(ENTITY_NAME_TYPES),
  }),
  object({
    type: literal("state"),
    state: optional(enums(ENTITY_CONTENT_STATE_VARIANTS)),
  }),
  object({
    type: literal("attribute"),
    attribute: string(),
  }),
  object({
    type: literal("text"),
    text: string(),
  }),
  object({
    type: literal("entity_id"),
  }),
]);

export const entityContentStruct = union([
  literal(false),
  string(),
  array(entityContentItemStruct),
]);
