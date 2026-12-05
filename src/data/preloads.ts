import type { LovelaceRawConfig } from "./lovelace/config/types";
import type { LovelaceResource } from "./lovelace/resource";
import type { RecorderInfo } from "./recorder";

export interface WindowWithPreloads extends Window {
  llConfProm?: Promise<LovelaceRawConfig>;
  llConfUrlPath?: string;
  llResProm?: Promise<LovelaceResource[]>;
  recorderInfoProm?: Promise<RecorderInfo>;
  entityStateThrottleMs?: () => number;
}

const HYPHENATED_NON_DASHBOARD_PATHS = ["developer-tools", "media-browser"];

export const getPreloadDashboardUrlPath = (
  pathname: string
): string | undefined => {
  const urlPath = pathname.split("/")[1];
  if (urlPath === "lovelace") {
    return urlPath;
  }
  return urlPath?.includes("-") &&
    !HYPHENATED_NON_DASHBOARD_PATHS.includes(urlPath)
    ? urlPath
    : undefined;
};
