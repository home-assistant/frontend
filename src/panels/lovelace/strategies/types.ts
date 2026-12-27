import type { LovelaceDashboardSuggestions } from "../../../data/lovelace/dashboard";
import type { LovelaceSectionConfig } from "../../../data/lovelace/config/section";
import type { LovelaceStrategyConfig } from "../../../data/lovelace/config/strategy";
import type { LovelaceConfig } from "../../../data/lovelace/config/types";
import type { LovelaceViewConfig } from "../../../data/lovelace/config/view";
import type { HomeAssistant } from "../../../types";
import type { LovelaceGenericElementEditor } from "../types";

export type LovelaceStrategyDependency =
  "entities" | "devices" | "areas" | "floors" | "labels" | "panels";

export interface LovelaceStrategyGenerateOptions {
  /** The result is shown in edit mode, so it may carry `metadata`. */
  editMode?: boolean;
}

export interface LovelaceStrategy<T = any> {
  generate(
    config: LovelaceStrategyConfig,
    hass: HomeAssistant,
    options?: LovelaceStrategyGenerateOptions
  ): Promise<T>;
  /**
   * @deprecated Declare `registryDependencies` instead. Kept only as a legacy
   * fallback for custom strategies; built-in strategies must not implement it.
   */
  shouldRegenerate?(
    config: LovelaceStrategyConfig,
    oldHass: HomeAssistant,
    newHass: HomeAssistant
  ): boolean;
  registryDependencies?: readonly LovelaceStrategyDependency[];
  getConfigElement?: () =>
    LovelaceStrategyEditor | Promise<LovelaceStrategyEditor>;
  noEditor?: boolean;
  configRequired?: boolean;
}

export interface LovelaceDashboardStrategy extends LovelaceStrategy<LovelaceConfig> {}

/**
 * Optional static `getCreateSuggestions` on dashboard strategy classes.
 * Used when opening the dashboard create dialog; see `loadDashboardStrategyWithCreateSuggestions`.
 */
export type LovelaceDashboardStrategyGetCreateSuggestions = (
  hass: HomeAssistant
) => LovelaceDashboardSuggestions | Promise<LovelaceDashboardSuggestions>;

export interface LovelaceViewStrategy extends LovelaceStrategy<LovelaceViewConfig> {}

export interface LovelaceSectionStrategy extends LovelaceStrategy<LovelaceSectionConfig> {
  getStubConfig?(
    hass: HomeAssistant
  ): LovelaceStrategyConfig | Promise<LovelaceStrategyConfig>;
}

export interface LovelaceStrategyEditor extends LovelaceGenericElementEditor {
  setConfig(config: LovelaceStrategyConfig): void;
}
