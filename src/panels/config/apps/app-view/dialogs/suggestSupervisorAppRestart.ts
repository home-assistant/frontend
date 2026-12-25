import type { LitElement } from "lit";
import type { HassioAddonDetails } from "../../../../../data/hassio/addon";
import { restartHassioAddon } from "../../../../../data/hassio/addon";
import { extractApiErrorMessage } from "../../../../../data/hassio/common";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../../dialogs/generic/show-dialog-box";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import type { CallWS } from "../../../../../types";

export const suggestSupervisorAppRestart = async (
  element: LitElement,
  localize: LocalizeFunc,
  callWS: CallWS,
  addon: HassioAddonDetails
): Promise<void> => {
  const confirmed = await showConfirmationDialog(element, {
    title: localize("ui.panel.config.apps.dashboard.restart_dialog.title", {
      name: addon.name,
    }),
    text: localize("ui.panel.config.apps.dashboard.restart_dialog.text"),
    confirmText: localize(
      "ui.panel.config.apps.dashboard.restart_dialog.restart"
    ),
    dismissText: localize("ui.common.cancel"),
  });
  if (confirmed) {
    try {
      await restartHassioAddon(callWS, addon.slug);
    } catch (err: any) {
      showAlertDialog(element, {
        title: localize("ui.panel.config.apps.dashboard.failed_to_restart", {
          name: addon.name,
        }),
        text: extractApiErrorMessage(err, localize),
      });
    }
  }
};
