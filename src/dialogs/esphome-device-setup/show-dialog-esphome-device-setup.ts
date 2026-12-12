import { fireEvent } from "../../common/dom/fire_event";
import type {
  ESPHomeDeviceCapabilities,
  ESPHomeDeviceWizard,
} from "../../data/esphome";
import type { ESPHomeRemoteConsumers } from "../../data/esphome_setup";

export const loadESPHomeDeviceSetupDialog = () =>
  import("./dialog-esphome-device-setup");

export interface ESPHomeDeviceSetupDialogParams {
  deviceId: string;
  deviceName?: string;
  capabilities?: ESPHomeDeviceCapabilities;
  wizard?: ESPHomeDeviceWizard;
  remoteConsumers?: ESPHomeRemoteConsumers;
  mediaPlayerSupported?: boolean;
  dialogClosedCallback?: () => void;
}

export const showESPHomeDeviceSetupDialog = (
  element: HTMLElement,
  dialogParams: ESPHomeDeviceSetupDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-esphome-device-setup",
    dialogImport: loadESPHomeDeviceSetupDialog,
    dialogParams,
  });
};
