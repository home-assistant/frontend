import { fireEvent } from "../../../../common/dom/fire_event";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";

export interface PerformActionDialogParams {
  config: CallServiceActionConfig;
  subtitle?: string;
  /** Called on every change, there is no save. */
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
