import type { EntityContent } from "../../../common/entity/entity_content";
import type { EntityNameItem } from "../../../common/entity/entity_name_config";
import type { ActionConfig } from "../../../data/lovelace/config/action";
import type { VisibilityCondition } from "../common/validate-condition";

export interface LovelaceHeadingBadgeConfig {
  type?: string;
  [key: string]: any;
  visibility?: VisibilityCondition[];
}

export interface ErrorBadgeConfig extends LovelaceHeadingBadgeConfig {
  type: string;
  error: string;
  origConfig: LovelaceHeadingBadgeConfig;
}

export interface EntityHeadingBadgeConfig extends LovelaceHeadingBadgeConfig {
  type?: "entity";
  entity: string;
  content?: EntityContent;
  icon?: string;
  show_icon?: boolean;
  color?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  /** @deprecated Use `content` instead */
  name?: string | EntityNameItem | EntityNameItem[];
  /** @deprecated Use an empty `content` instead */
  show_state?: boolean;
  /** @deprecated Use `content` instead */
  state_content?: string | string[];
}

export interface ButtonHeadingBadgeConfig extends LovelaceHeadingBadgeConfig {
  type: "button";
  text?: string;
  label?: string;
  icon?: string;
  color?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}
