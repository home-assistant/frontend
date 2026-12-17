import { ensureArray } from "../array/ensure-array";
import {
  DEFAULT_NAME_PARTS,
  ENTITY_CONTENT_STATE_VARIANTS,
  entityNameItemToContentPart,
  type EntityContentPart,
  type EntityContentStateVariant,
} from "./entity_content";
import type { EntityNameItem, EntityNameType } from "./entity_name_config";

export type LegacyEntityName = string | EntityNameItem | EntityNameItem[];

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

const stateContentToContentPart = (content: string): EntityContentPart => {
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
): EntityContentPart[] | undefined => {
  if (content == null) {
    return undefined;
  }
  const contents = ensureArray(content);
  if (!contents.length) {
    return [{ type: "state" }];
  }
  return contents.map(stateContentToContentPart);
};

const legacyNameToParts = (name?: LegacyEntityName): EntityContentPart[] => {
  if (name == null) {
    return DEFAULT_NAME_PARTS;
  }
  if (typeof name === "string") {
    return [{ type: "text", text: name }];
  }
  return ensureArray(name).map(entityNameItemToContentPart);
};

export const stateContentWithNameToContent = (
  stateContent: string | string[] | undefined,
  name: LegacyEntityName | undefined
): EntityContentPart[] | undefined => {
  if (stateContent == null) {
    return undefined;
  }
  const contents = ensureArray(stateContent);
  if (!contents.includes("name")) {
    return stateContentToContent(contents);
  }
  const nameParts = legacyNameToParts(name);
  return contents.flatMap((content) => {
    if (content === "name") {
      return nameParts;
    }
    return stateContentToContentPart(content);
  });
};

export const entityContentToStateContent = (
  parts: EntityContentPart[]
): string[] => {
  const contents: string[] = [];
  parts.forEach((part) => {
    if (part.type === "state") {
      contents.push(part.state ?? "state");
    }
    if (part.type === "attribute") {
      contents.push(part.attribute);
    }
  });
  return contents;
};
