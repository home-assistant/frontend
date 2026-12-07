import { fireEvent } from "../../../../common/dom/fire_event";

export type ToolsStateEntityView = "details" | "set-state";

export interface ToolsStateEntityDialogParams {
  /** The entity to show. Without one, Set state opens with no entity picked. */
  entityId?: string;
  /** The view to open on. Details by default. */
  view?: ToolsStateEntityView;
}

export const loadToolsStateEntityDialog = () =>
  import("./dialog-tools-state-entity");

/** Open an entity's details, or its Set state view, from the States tool. */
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
