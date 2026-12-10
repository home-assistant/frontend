import { ensureArray } from "../array/ensure-array";
import {
  ENTITY_CONTENT_STATE_VARIANTS,
  type EntityContentItem,
  type EntityContentStateVariant,
} from "./entity_content";
import type { EntityNameType } from "./entity_name_config";

const STATE_VARIANTS = new Set<string>(ENTITY_CONTENT_STATE_VARIANTS);

const LEGACY_NAME_CONTENTS: Record<string, EntityNameType> = {
  name: "entity",
  device_name: "device",
  parent_device_name: "parent_device",
  area_name: "area",
  floor_name: "floor",
};

const LEGACY_STATE_VARIANTS: Record<string, EntityContentStateVariant> = {
  "last-changed": "last_changed",
  "last-updated": "last_updated",
};

const stateContentToContentItem = (content: string): EntityContentItem => {
  if (content === "state") {
    return { type: "state" };
  }
  if (content === "entity-id") {
    return { type: "entity_id" };
  }
  const variant = LEGACY_STATE_VARIANTS[content] ?? content;
  if (STATE_VARIANTS.has(variant)) {
    return { type: "state", state: variant as EntityContentStateVariant };
  }
  const nameType = LEGACY_NAME_CONTENTS[content];
  if (nameType) {
    return { type: "name", name: nameType };
  }
  return { type: "attribute", attribute: content };
};

export const stateContentToContent = (
  content?: string | string[]
): EntityContentItem[] | undefined => {
  if (content == null) {
    return undefined;
  }
  const contents = ensureArray(content);
  if (!contents.length) {
    return [{ type: "state" }];
  }
  return contents.map(stateContentToContentItem);
};

export const entityContentToStateContent = (
  items: EntityContentItem[]
): string[] => {
  const contents: string[] = [];
  items.forEach((item) => {
    if (item.type === "state") {
      contents.push(item.state ?? "state");
    }
    if (item.type === "attribute") {
      contents.push(item.attribute);
    }
  });
  return contents;
};
