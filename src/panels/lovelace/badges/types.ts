import type { EntityNameItem } from "../../../common/entity/compute_entity_name_display";
import type { EntityContent } from "../../../common/entity/entity_content";
import type { ActionConfig } from "../../../data/lovelace/config/action";
import type { LovelaceBadgeConfig } from "../../../data/lovelace/config/badge";
import type { MeteredResourceType } from "../../../data/energy";
import type { LegacyStateFilter } from "../common/evaluate-filter";
import type { Condition } from "../common/validate-condition";
import type { EntityFilterEntityConfig } from "../entity-rows/types";
import type { DisplayType } from "./hui-entity-badge";
import type { TimestampRenderingFormat } from "../components/types";

export interface EntityFilterBadgeConfig extends LovelaceBadgeConfig {
  type: "entity-filter";
  entities: (EntityFilterEntityConfig | string)[];
  state_filter?: LegacyStateFilter[];
  conditions?: Condition[];
}

export interface ErrorBadgeConfig extends LovelaceBadgeConfig {
  error: string;
  origConfig: LovelaceBadgeConfig;
}

export interface StateLabelBadgeConfig extends LovelaceBadgeConfig {
  entity: string;
  name?: string;
  icon?: string;
  image?: string;
  color?: string;
  show_name?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface AlertBadgeConfig extends LovelaceBadgeConfig {
  type: "alert";
  entity: string;
  name?: string | EntityNameItem | EntityNameItem[];
  icon?: string;
  alert_color?: string;
  clear_color?: string;
  pulse?: boolean;
  show_name?: boolean;
  show_state?: boolean;
  show_icon?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface ShortcutBadgeConfig extends LovelaceBadgeConfig {
  text?: string;
  icon?: string;
  color?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface EntityBadgeConfig extends LovelaceBadgeConfig {
  type: "entity";
  entity?: string;
  label?: EntityContent;
  content?: EntityContent;
  icon?: string;
  color?: string;
  show_icon?: boolean;
  show_entity_picture?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  time_format?: TimestampRenderingFormat;
  /** @deprecated Use `label` or `content` instead */
  name?: string | EntityNameItem | EntityNameItem[];
  /** @deprecated Use `label` instead */
  show_name?: boolean;
  /** @deprecated Use an empty `content` instead */
  show_state?: boolean;
  /** @deprecated Use `content` instead */
  state_content?: string | string[];
  /** @deprecated Use `label` and `content` instead */
  display_type?: DisplayType;
}

interface EnergyTotalBadgeConfig extends LovelaceBadgeConfig {
  title?: string;
  collection_key?: string;
}

export interface PowerTotalBadgeConfig extends EnergyTotalBadgeConfig {
  type: "power-total";
}

export interface EnergyRateTotalBadgeConfig extends EnergyTotalBadgeConfig {
  type: "energy-rate-total";
  resource: MeteredResourceType;
}

export interface WaterTotalBadgeConfig extends EnergyTotalBadgeConfig {
  type: "water-total";
}

export interface GasTotalBadgeConfig extends EnergyTotalBadgeConfig {
  type: "gas-total";
}

export type RateTotalBadgeConfig =
  EnergyRateTotalBadgeConfig | WaterTotalBadgeConfig | GasTotalBadgeConfig;

export interface ZigbeeHealthBadgeConfig extends LovelaceBadgeConfig {
  type: "zigbee-health";
}
