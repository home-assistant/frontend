import type { LocalizeFunc } from "../../common/translations/localize";
import { resolveHassUrl } from "../../common/url/hass-url";
import type { CallWS } from "../../types";

export const supervisorUrl = (path: string): string =>
  resolveHassUrl(`/api/hassio/${path}`);

export interface HassioResponse<T> {
  data: T;
  message?: string;
  result: "ok" | "error";
}

export interface HassioStats {
  blk_read: number;
  blk_write: number;
  cpu_percent: number | null;
  cpu_system_usage: number;
  cpu_usage: number;
  memory_limit: number;
  memory_percent: number;
  memory_usage: number;
  network_rx: number;
  network_tx: number;
  online_cpus: number;
}

export const extractApiErrorMessage = (
  error: any,
  localize: LocalizeFunc
): string => {
  const message =
    typeof error === "string"
      ? error
      : error?.body && typeof error.body === "object"
        ? error.body.message
        : error?.body || error?.message;

  return typeof message === "string" && message
    ? message
    : localize("ui.errors.supervisor.unknown_error");
};

const ignoredStatusCodes = new Set([502, 503, 504]);

export const ignoreSupervisorError = (error): boolean => {
  if (error && error.status_code && ignoredStatusCodes.has(error.status_code)) {
    return true;
  }
  if (
    error &&
    error.message &&
    (error.message.includes("ERR_CONNECTION_CLOSED") ||
      error.message.includes("ERR_CONNECTION_RESET"))
  ) {
    return true;
  }
  return false;
};

export const fetchHassioStats = async (
  callWS: CallWS,
  container: string
): Promise<HassioStats> => {
  return callWS({
    type: "supervisor/api",
    endpoint: `/${container}/stats`,
    method: "get",
  });
};
