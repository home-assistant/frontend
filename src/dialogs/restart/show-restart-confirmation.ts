import type { Connection } from "home-assistant-js-websocket";
import { html, nothing } from "lit";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-alert";
import {
  getBackupState,
  type BackupManagerState,
} from "../../data/backup_manager";
import {
  extractApiErrorMessage,
  ignoreSupervisorError,
} from "../../data/hassio/common";
import { rebootHost, shutdownHost } from "../../data/hassio/host";
import type { HomeAssistant } from "../../types";
import { HOST_ACTION_TOAST_ID, showToast } from "../../util/toast";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../generic/show-dialog-box";
import "./automation-restart-status";
import { showRestartWaitDialog } from "./show-dialog-restart";

export type RestartAction =
  "restart" | "reboot" | "shutdown" | "restart-safe-mode";

function getBackupProgressMessage(
  localize: LocalizeFunc,
  backupState: BackupManagerState
) {
  switch (backupState) {
    case "create_backup":
      return localize("ui.dialogs.restart.backup_in_progress");
    case "receive_backup":
      return localize("ui.dialogs.restart.upload_in_progress");
    case "restore_backup":
      return localize("ui.dialogs.restart.restore_in_progress");
    default:
      return "";
  }
}

export async function confirmRestartAction(
  element: HTMLElement,
  localize: LocalizeFunc,
  connection: Connection,
  action: RestartAction,
  run: () => Promise<void>
) {
  const backupState = await getBackupState(connection).catch(
    () => "idle" as const
  );
  const backupProgressMessage = getBackupProgressMessage(localize, backupState);
  const confirmed = await showConfirmationDialog(element, {
    title: localize(`ui.dialogs.restart.${action}.confirm_title`),
    text: html`${localize(`ui.dialogs.restart.${action}.confirm_description`)}${
        backupProgressMessage
          ? html`<br /><br /><ha-alert>${backupProgressMessage}</ha-alert>`
          : nothing
      } <br /><br /><automation-restart-status></automation-restart-status>`,
    confirmText: localize(
      `ui.dialogs.restart.${action}.confirm_action${backupState === "idle" ? "" : "_backup"}`
    ),
    destructive: true,
  });

  if (!confirmed) {
    return false;
  }

  if (backupState !== "idle") {
    showRestartWaitDialog(element, {
      title: localize(`ui.dialogs.restart.${action}.title`),
      initialBackupState: backupState,
      action: run,
    });
  } else {
    run();
  }
  return true;
}

export function showRestartConfirmation(
  element: HTMLElement,
  localize: LocalizeFunc,
  connection: Connection,
  callService: HomeAssistant["callService"],
  action: "restart" | "restart-safe-mode" = "restart"
) {
  return confirmRestartAction(
    element,
    localize,
    connection,
    action,
    async () => {
      try {
        await callService(
          "homeassistant",
          "restart",
          action === "restart-safe-mode" ? { safe_mode: true } : undefined
        );
      } catch (err: any) {
        showAlertDialog(element, {
          title: localize(`ui.dialogs.restart.${action}.failed`),
          text: err.message,
        });
      }
    }
  );
}

export function showHostActionConfirmation(
  element: HTMLElement,
  localize: LocalizeFunc,
  connection: Connection,
  callWS: HomeAssistant["callWS"],
  action: "reboot" | "shutdown"
) {
  return confirmRestartAction(
    element,
    localize,
    connection,
    action,
    async () => {
      showToast(element, {
        id: HOST_ACTION_TOAST_ID,
        message: localize(`ui.dialogs.restart.${action}.action_toast`),
        duration: -1,
      });

      try {
        if (action === "reboot") {
          await rebootHost(callWS);
        } else {
          await shutdownHost(callWS);
        }
      } catch (err: any) {
        // Ignore connection errors, these are all expected
        if (connection.connected && !ignoreSupervisorError(err)) {
          showToast(element, {
            id: HOST_ACTION_TOAST_ID,
            message: "",
            duration: 0,
          });
          showAlertDialog(element, {
            title: localize(`ui.dialogs.restart.${action}.failed`),
            text: extractApiErrorMessage(err, localize),
          });
        }
      }
    }
  );
}
