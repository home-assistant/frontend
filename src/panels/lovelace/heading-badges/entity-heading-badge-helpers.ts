import { stateContentWithNameToContent } from "../../../common/entity/legacy_state_content";
import type { EntityHeadingBadgeConfig } from "./types";

export const DEFAULT_CONFIG: Partial<EntityHeadingBadgeConfig> = {
  type: "entity",
  show_icon: true,
};

export const migrateEntityHeadingBadgeConfig = (
  config: EntityHeadingBadgeConfig
): EntityHeadingBadgeConfig => {
  const { name, show_state, state_content, ...rest } = config;
  if (
    name === undefined &&
    show_state === undefined &&
    state_content === undefined
  ) {
    return config;
  }

  const newConfig: EntityHeadingBadgeConfig = { ...rest };

  if (config.content !== undefined) {
    return newConfig;
  }

  if (show_state === false) {
    newConfig.content = [];
    return newConfig;
  }

  const content = stateContentWithNameToContent(state_content, name);
  if (content !== undefined) {
    newConfig.content = content;
  }
  return newConfig;
};
