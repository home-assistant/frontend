import { fireEvent } from "../../../../../common/dom/fire_event";
import type { MatterSharedDevice } from "../../../../../external_app/external_messaging";

export interface MatterAddDeviceDialogParams {
  /** Device another controller shared with the app, to add after confirming. */
  sharedDevice?: MatterSharedDevice;
}

export const loadAddDeviceDialog = () => import("./dialog-matter-add-device");

export const showMatterAddDeviceDialog = (
  element: HTMLElement,
  dialogParams: MatterAddDeviceDialogParams = {}
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-matter-add-device",
    dialogImport: loadAddDeviceDialog,
    dialogParams,
  });
};
