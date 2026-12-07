import { fireEvent } from "../../../../common/dom/fire_event";

export type ToolsStateEntityView = "details" | "set-state";

export interface ToolsStateEntityDialogParams {
  /** Without one, Set state opens with no entity picked. */
  entityId?: string;
  view?: ToolsStateEntityView;
}

export const loadToolsStateEntityDialog = () =>
  import("./dialog-tools-state-entity");

export const showToolsStateEntityDialog = (
  element: HTMLElement,
  dialogParams: ToolsStateEntityDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-tools-state-entity",
    dialogImport: loadToolsStateEntityDialog,
    dialogParams,
  });
};
