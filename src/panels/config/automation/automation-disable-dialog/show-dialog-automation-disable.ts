import { fireEvent } from "../../../../common/dom/fire_event";
import type { HaDurationData } from "../../../../components/ha-duration-input";

export const loadAutomationDisableDialog = () =>
  import("./dialog-automation-disable");

export interface AutomationDisableDialogParams {
  name: string;
  disable: (duration: HaDurationData) => Promise<unknown>;
}

export const showAutomationDisableDialog = (
  element: HTMLElement,
  dialogParams: AutomationDisableDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "ha-dialog-automation-disable",
    dialogImport: loadAutomationDisableDialog,
    dialogParams,
  });
};
