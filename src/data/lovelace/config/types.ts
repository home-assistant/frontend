import type { Connection } from "home-assistant-js-websocket";
import type { HomeAssistant } from "../../../types";
import type { LovelaceResource } from "../resource";
import type { DashboardNavigationConfig } from "./navigation-settings";
import type { LovelaceStrategyConfig } from "./strategy";
import type {
  LovelaceDashboardBackgroundConfig,
  LovelaceViewRawConfig,
} from "./view";

export interface LovelaceDashboardBaseConfig {}

export interface LovelaceConfig extends LovelaceDashboardBaseConfig {
  background?: LovelaceDashboardBackgroundConfig;
  navigation?: DashboardNavigationConfig;
  views: LovelaceViewRawConfig[];
}

export interface LovelaceDashboardStrategyConfig extends LovelaceDashboardBaseConfig {
  strategy: LovelaceStrategyConfig;
}

export interface LegacyLovelaceConfig extends LovelaceConfig {
  resources?: LovelaceResource[];
}

export type LovelaceRawConfig =
  LovelaceConfig | LovelaceDashboardStrategyConfig;

export function isStrategyDashboard(
  config: LovelaceRawConfig
): config is LovelaceDashboardStrategyConfig {
  return "strategy" in config;
}

export const fetchConfig = (
  conn: Connection,
  urlPath: string | null,
  force: boolean
): Promise<LovelaceRawConfig> =>
  conn.sendMessagePromise({
    type: "lovelace/config",
    url_path: urlPath,
    force,
  });

export const saveConfig = (
  callWS: HomeAssistant["callWS"],
  urlPath: string | null,
  config: LovelaceRawConfig
): Promise<void> =>
  callWS({
    type: "lovelace/config/save",
    url_path: urlPath,
    config,
  });
