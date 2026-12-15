import { ensureArray } from "../../../common/array/ensure-array";
import {
  entityNameItemToContentPart,
  entityNameToContent,
  type EntityContent,
  type EntityContentPart,
} from "../../../common/entity/entity_content";
import { stateContentToContent } from "../../../common/entity/legacy_state_content";
import type { EntityBadgeConfig } from "./types";

type LegacyName = EntityBadgeConfig["name"];

export const DEFAULT_NAME_PARTS: EntityContentPart[] = [
  { type: "name", name: "device" },
  { type: "name", name: "entity" },
];

const legacyNameToParts = (name: LegacyName): EntityContentPart[] => {
  if (name == null) {
    return DEFAULT_NAME_PARTS;
  }
  if (typeof name === "string") {
    return [{ type: "text", text: name }];
  }
  return ensureArray(name).map(entityNameItemToContentPart);
};

const legacyNameToContent = (name: LegacyName): EntityContent =>
  entityNameToContent(name) ?? DEFAULT_NAME_PARTS;

const legacyStateToContent = (
  stateContent: string | string[] | undefined,
  name: LegacyName
): EntityContent | undefined => {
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
    return stateContentToContent(content) ?? [];
  });
};

export const migrateEntityBadgeConfig = (
  config: EntityBadgeConfig
): EntityBadgeConfig => {
  const { name, show_name, show_state, state_content, display_type, ...rest } =
    config;
  if (
    name === undefined &&
    show_name === undefined &&
    show_state === undefined &&
    state_content === undefined &&
    display_type === undefined
  ) {
    return config;
  }

  const showName = show_name ?? display_type === "complete";
  const showState = show_state ?? display_type !== "minimal";

  const newConfig: EntityBadgeConfig = { ...rest };

  if (config.label === undefined && showName && showState) {
    newConfig.label = legacyNameToContent(name);
  }

  if (config.content !== undefined) {
    return newConfig;
  }

  if (showState) {
    const content = legacyStateToContent(state_content, name);
    if (content !== undefined) {
      newConfig.content = content;
    }
    return newConfig;
  }

  if (showName) {
    newConfig.content = legacyNameToContent(name);
    return newConfig;
  }

  newConfig.content = [];
  return newConfig;
};
