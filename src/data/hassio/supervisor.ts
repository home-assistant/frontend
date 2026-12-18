import type { HomeAssistant, HomeAssistantApi, PanelInfo } from "../../types";
import type { SupervisorArch } from "../supervisor/supervisor";
import type { AddonState } from "./addon";
import { supervisorUrl, type HassioResponse } from "./common";

export interface HassioHomeAssistantInfo {
  arch: SupervisorArch | null;
  audio_input: string | null;
  audio_output: string | null;
  backups_exclude_database: boolean;
  boot: boolean;
  duplicate_log_file: boolean;
  image: string;
  ip_address: string;
  machine: string | null;
  port: number;
  ssl: boolean;
  update_available: boolean;
  version_latest: string | null;
  version: string | null;
  watchdog: boolean;
}

export interface HassioSupervisorInfoAddon {
  icon: boolean;
  name: string;
  repository: string;
  slug: string;
  state: AddonState;
  update_available: boolean;
  version: string;
  version_latest: string;
}

export interface HassioSupervisorInfoRepository {
  name: string;
  slug: string;
}

export interface HassioSupervisorInfo {
  addons: HassioSupervisorInfoAddon[];
  addons_repositories: HassioSupervisorInfoRepository[];
  arch: SupervisorArch;
  auto_update: boolean;
  channel: string;
  country: string | null;
  debug: boolean;
  debug_block: boolean;
  detect_blocking_io: boolean;
  diagnostics: boolean | null;
  feature_flags: Record<string, boolean>;
  healthy: boolean;
  ip_address: string;
  logging: string;
  supported: boolean;
  timezone: string | null;
  update_available: boolean;
  version: string;
  version_latest: string;
  wait_boot: number;
}

export interface HassioInfo {
  arch: SupervisorArch;
  channel: string;
  docker: string;
  features: string[];
  hassos: string | null;
  homeassistant: string | null;
  hostname: string | null;
  logging: string;
  machine: string | null;
  machine_id: string | null;
  state:
    | "initialize"
    | "setup"
    | "startup"
    | "running"
    | "freeze"
    | "shutdown"
    | "stopping"
    | "close";
  operating_system: string | null;
  supervisor: string;
  supported: boolean;
  supported_arch: SupervisorArch[];
  timezone: string;
}

export interface HassioBoots {
  boots: Record<number, string>;
}

export type HassioPanelInfo = PanelInfo<
  | undefined
  | {
      ingress?: string;
    }
>;

export interface SupervisorOptions {
  channel?: "beta" | "dev" | "stable";
  diagnostics?: boolean;
  addons_repositories?: string[];
}

export const reloadSupervisor = async (callWS: HomeAssistant["callWS"]) => {
  await callWS({
    type: "supervisor/api",
    endpoint: "/supervisor/reload",
    method: "post",
  });
};

export const restartSupervisor = async (callWS: HomeAssistant["callWS"]) => {
  await callWS({
    type: "supervisor/api",
    endpoint: "/supervisor/restart",
    method: "post",
    timeout: null,
  });
};

export const updateSupervisor = async (callWS: HomeAssistant["callWS"]) => {
  await callWS({
    type: "supervisor/api",
    endpoint: "/supervisor/update",
    method: "post",
    timeout: null,
  });
};

export const fetchHassioHomeAssistantInfo = async (
  callWS: HomeAssistant["callWS"]
): Promise<HassioHomeAssistantInfo> =>
  callWS({
    type: "supervisor/api",
    endpoint: "/core/info",
    method: "get",
  });

export const fetchHassioSupervisorInfo = async (
  callWS: HomeAssistant["callWS"]
): Promise<HassioSupervisorInfo> =>
  callWS({
    type: "supervisor/api",
    endpoint: "/supervisor/info",
    method: "get",
  });

export const fetchHassioInfo = async (
  callWS: HomeAssistant["callWS"]
): Promise<HassioInfo> =>
  callWS({
    type: "supervisor/api",
    endpoint: "/info",
    method: "get",
  });

export const fetchHassioBoots = async (api: HomeAssistantApi) =>
  api.callApi<HassioResponse<HassioBoots>>("GET", `hassio/host/logs/boots`);

export const fetchHassioLogsLegacy = async (
  api: HomeAssistantApi,
  provider: string
) =>
  api.callApi<string>(
    "GET",
    `hassio/${provider.includes("_") ? `addons/${provider}` : provider}/logs`
  );

export const fetchHassioLogs = async (
  api: HomeAssistantApi,
  provider: string,
  range?: string,
  boot = 0
) =>
  api.callApiRaw(
    "GET",
    `hassio/${provider.includes("_") ? `addons/${provider}` : provider}/logs${boot !== 0 ? `/boots/${boot}` : ""}`,
    undefined,
    range
      ? {
          Range: range,
        }
      : undefined
  );

export const fetchHassioLogsFollow = async (
  api: HomeAssistantApi,
  provider: string,
  signal: AbortSignal,
  lines = 100,
  boot = 0
) =>
  api.callApiRaw(
    "GET",
    `hassio/${provider.includes("_") ? `addons/${provider}` : provider}/logs${boot !== 0 ? `/boots/${boot}` : ""}/follow?lines=${lines}`,
    undefined,
    undefined,
    signal
  );

export const fetchHassioLogsFollowSkip = async (
  api: HomeAssistantApi,
  provider: string,
  signal: AbortSignal,
  cursor: string,
  skipLines: number,
  lines = 100,
  boot = 0
) =>
  api.callApiRaw(
    "GET",
    `hassio/${provider.includes("_") ? `addons/${provider}` : provider}/logs${boot !== 0 ? `/boots/${boot}` : ""}/follow`,
    undefined,
    {
      Range: `entries=${cursor}:${skipLines}:${lines}`,
    },
    signal
  );

export const getHassioLogDownloadUrl = (provider: string) =>
  supervisorUrl(
    `${provider.includes("_") ? `addons/${provider}` : provider}/logs`
  );

export const getHassioLogDownloadLinesUrl = (
  provider: string,
  lines: number,
  boot = 0
) =>
  supervisorUrl(
    `${
      provider.includes("_") ? `addons/${provider}` : provider
    }/logs${boot !== 0 ? `/boots/${boot}` : ""}?lines=${lines}`
  );

export const setSupervisorOption = async (
  callWS: HomeAssistant["callWS"],
  data: SupervisorOptions
) => {
  await callWS({
    type: "supervisor/api",
    endpoint: "/supervisor/options",
    method: "post",
    data,
  });
};

export const coreLatestLogsUrl = supervisorUrl("core/logs/latest");
