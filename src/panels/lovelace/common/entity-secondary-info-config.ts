import type {
  EntityContent,
  EntityContentPart,
} from "../../../common/entity/entity_content";
import {
  stateContentWithNameToContent,
  type LegacyEntityName,
} from "../../../common/entity/legacy_state_content";
import { isCustomType } from "../../../data/lovelace_custom_cards";

interface LegacySecondaryInfoConfig {
  type?: string;
  name?: LegacyEntityName;
  secondary?: EntityContent;
  secondary_info?: string | string[];
}

const SUBSTITUTIONS: Record<string, string | undefined> = {
  "last-changed": "last_changed",
  "last-updated": "last_updated",
  "last-triggered": "last_triggered",
  position: "current_position",
  "tilt-position": "current_tilt_position",
  area: "area_name",
  none: undefined,
};

export const secondaryInfoToContent = (
  secondaryInfo: string | string[] | undefined,
  name: LegacyEntityName | undefined
): EntityContentPart[] | undefined => {
  if (secondaryInfo === "") {
    return undefined;
  }
  if (typeof secondaryInfo === "string" && secondaryInfo in SUBSTITUTIONS) {
    const substitution = SUBSTITUTIONS[secondaryInfo];
    return stateContentWithNameToContent(substitution, name);
  }
  return stateContentWithNameToContent(secondaryInfo, name);
};

export const migrateSecondaryInfoConfig = <T extends LegacySecondaryInfoConfig>(
  config: T
): T => {
  // Custom elements own their config schema and may use the same option with
  // a different meaning, leave them untouched
  if (config.type !== undefined && isCustomType(config.type)) {
    return config;
  }
  if (config.secondary_info === undefined) {
    return config;
  }
  const { secondary_info, ...rest } = config;
  const newConfig = { ...rest } as T;
  if (config.secondary !== undefined) {
    return newConfig;
  }
  const content = secondaryInfoToContent(secondary_info, config.name);
  if (content !== undefined) {
    newConfig.secondary = content;
  }
  return newConfig;
};
