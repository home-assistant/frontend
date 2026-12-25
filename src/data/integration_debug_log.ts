import { showAlertDialog } from "../dialogs/generic/show-dialog-box";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../types";
import { fileDownload } from "../util/file_download";
import { getSignedPath } from "./auth";
import {
  getCoreLogFileDownloadUnavailableReason,
  getErrorLogDownloadUrl,
} from "./error_log";

/**
 * Returns whether the core log file can be downloaded.
 * If not, explains why to the user in an alert dialog.
 */
export const checkDebugLogDownloadAvailable = (
  element: HTMLElement,
  localize: HomeAssistantInternationalization["localize"],
  config: HomeAssistantConfig["config"]
): boolean => {
  const reason = getCoreLogFileDownloadUnavailableReason(config);
  if (!reason) {
    return true;
  }
  showAlertDialog(element, {
    title: localize("ui.panel.config.logs.log_file_disabled_title"),
    text: localize(
      `ui.panel.config.logs.log_file_disabled_debug_download.${reason}`
    ),
  });
  return false;
};

export const downloadIntegrationDebugLog = async (
  callWS: HomeAssistantApi["callWS"],
  config: HomeAssistantConfig["config"],
  domain: string
) => {
  const timeString = new Date().toISOString().replace(/:/g, "-");
  const logFileName = `home-assistant_${domain}_${timeString}.log`;
  const signedUrl = await getSignedPath(callWS, getErrorLogDownloadUrl(config));
  fileDownload(signedUrl.path, logFileName);
};
