import { fireEvent } from "../../../../../common/dom/fire_event";
import type { DeviceRegistryEntry } from "../../../../../data/device/device_registry";

export interface ZWaveJSRefreshNodeValuesDialogParams {
  device: DeviceRegistryEntry;
}

export const loadRefreshNodeValuesDialog = () =>
  import("./dialog-zwave_js-refresh-node-values");

export const showZWaveJSRefreshNodeValuesDialog = (
  element: HTMLElement,
  dialogParams: ZWaveJSRefreshNodeValuesDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-zwave_js-refresh-node-values",
    dialogImport: loadRefreshNodeValuesDialog,
    dialogParams,
  });
};
