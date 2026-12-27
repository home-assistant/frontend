import { fireEvent } from "../../../common/dom/fire_event";
import { cloudLogout, removeCloudData } from "../../../data/cloud";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type { HomeAssistant } from "../../../types";

// Confirms, then wipes every trace of the cloud account from this instance.
// `signOutFirst` is for callers reached while signed in: the session has to go
// before the data can.
export const confirmDeleteCloudData = async (
  element: HTMLElement,
  localize: LocalizeFunc,
  callApi: HomeAssistant["callApi"],
  callWS: HomeAssistant["callWS"],
  { signOutFirst = false }: { signOutFirst?: boolean } = {}
): Promise<boolean> => {
  const confirm = await showConfirmationDialog(element, {
    title: localize("ui.panel.config.cloud.account.reset_data_confirm_title"),
    text: localize("ui.panel.config.cloud.account.reset_data_confirm_text"),
    confirmText: localize("ui.panel.config.cloud.account.reset"),
    destructive: true,
  });

  if (!confirm) {
    return false;
  }

  try {
    if (signOutFirst) {
      await cloudLogout(callApi);
    }
    await removeCloudData(callWS);
  } catch (err: any) {
    showAlertDialog(element, {
      title: localize("ui.panel.config.cloud.account.reset_data_failed"),
      text: err?.message,
    });
    return false;
  } finally {
    fireEvent(element, "ha-refresh-cloud-status");
  }

  return true;
};
