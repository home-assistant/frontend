import { fireEvent } from "../../../common/dom/fire_event";
import type { DataEntryFlowProgress } from "../../../data/data_entry_flow";

export interface DiscoveredDeviceDialogParams {
  flow: DataEntryFlowProgress;
  title: string;
  integrationName: string;
  // Starts the config flow, after this dialog is closed
  add: () => void;
  // Undefined when the flow can't be ignored
  ignore?: () => Promise<unknown>;
}

export type DiscoverySource =
  "network" | "bluetooth" | "usb" | "hassio" | "hardware";

export const discoverySource = (flow: DataEntryFlowProgress): DiscoverySource =>
  (["bluetooth", "usb", "hassio", "hardware"] as const).find(
    (source) => source === flow.context.source
  ) ?? "network";

// What a discovery knows besides the name, like the address
export const discoveryDetails = (flow: DataEntryFlowProgress): string[] =>
  Object.entries(flow.context.title_placeholders || {})
    .filter(([key]) => key !== "name")
    .map(([, value]) => value);

export const showDiscoveredDeviceDialog = (
  element: HTMLElement,
  params: DiscoveredDeviceDialogParams
) =>
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-discovered-device",
    dialogParams: params,
    dialogImport: () => import("./dialog-discovered-device"),
  });
