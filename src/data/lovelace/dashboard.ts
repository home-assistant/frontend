import type { HomeAssistant } from "../../types";

export type LovelaceDashboard =
  LovelaceYamlDashboard | LovelaceStorageDashboard;

interface LovelaceGenericDashboard {
  id: string;
  url_path: string;
  require_admin: boolean;
  show_in_sidebar: boolean;
  icon?: string;
  title: string;
}

export interface LovelaceYamlDashboard extends LovelaceGenericDashboard {
  mode: "yaml";
  filename: string;
}

export interface LovelaceStorageDashboard extends LovelaceGenericDashboard {
  mode: "storage";
}

export interface LovelaceDashboardMutableParams {
  require_admin: boolean;
  show_in_sidebar: boolean;
  icon?: string;
  title: string;
}

export interface LovelaceDashboardCreateParams extends LovelaceDashboardMutableParams {
  url_path: string;
  mode: "storage";
}

/** Optional suggested values for dashboard creation (for example from a strategy). */
export interface LovelaceDashboardSuggestions {
  title?: string;
  icon?: string;
}

export const fetchDashboards = (
  callWS: HomeAssistant["callWS"]
): Promise<LovelaceDashboard[]> =>
  callWS({
    type: "lovelace/dashboards/list",
  });

export const createDashboard = (
  callWS: HomeAssistant["callWS"],
  values: LovelaceDashboardCreateParams
) =>
  callWS<LovelaceDashboard>({
    type: "lovelace/dashboards/create",
    ...values,
  });

export const updateDashboard = (
  callWS: HomeAssistant["callWS"],
  id: string,
  updates: Partial<LovelaceDashboardMutableParams>
) =>
  callWS<LovelaceDashboard>({
    type: "lovelace/dashboards/update",
    dashboard_id: id,
    ...updates,
  });

export const deleteDashboard = (callWS: HomeAssistant["callWS"], id: string) =>
  callWS({
    type: "lovelace/dashboards/delete",
    dashboard_id: id,
  });
