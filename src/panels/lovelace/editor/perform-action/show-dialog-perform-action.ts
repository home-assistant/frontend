import { fireEvent } from "../../../../common/dom/fire_event";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";

/** Parameters for the dialog that edits a dashboard action that performs a service. */
export interface PerformActionDialogParams {
  config: CallServiceActionConfig;
  /** Name of the interaction, like the tap behavior, shown under the action. */
  subtitle?: string;
  /** Gets every change right away, the dialog has no save button. */
  valueChanged: (config: CallServiceActionConfig) => void;
  /** Picks another service, called after the dialog closed. */
  replace: (config: CallServiceActionConfig) => void;
  run: (config: CallServiceActionConfig) => void;
}

const loadDialog = () => import("./dialog-perform-action");

export const showPerformActionDialog = (
  element: HTMLElement,
  dialogParams: PerformActionDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-perform-action",
    dialogImport: loadDialog,
    dialogParams,
  });
};
