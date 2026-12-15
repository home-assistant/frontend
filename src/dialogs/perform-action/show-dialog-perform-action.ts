import { fireEvent } from "../../common/dom/fire_event";
import type { ServiceAction } from "../../data/script";

export interface PerformActionDialogParams {
  title?: string;
  value?: ServiceAction;
  save: (value: ServiceAction) => void;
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
