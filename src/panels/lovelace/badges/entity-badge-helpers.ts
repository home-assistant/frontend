import {
  DEFAULT_NAME_PARTS,
  entityNameToContent,
  type EntityContent,
} from "../../../common/entity/entity_content";
import { stateContentWithNameToContent } from "../../../common/entity/legacy_state_content";
import type { EntityBadgeConfig } from "./types";

const legacyNameToContent = (name: EntityBadgeConfig["name"]): EntityContent =>
  entityNameToContent(name) ?? DEFAULT_NAME_PARTS;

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
    const content = stateContentWithNameToContent(state_content, name);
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
