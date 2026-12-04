import { fireEvent } from "../../../../common/dom/fire_event";

export interface ToolsSetStateDialogParams {
  /** The entity to load into the form, if any. */
  entityId?: string;
}

export const loadToolsSetStateDialog = () => import("./dialog-tools-set-state");

/**
 * Open the Set state popover, anchored to the button that opened it on wide
 * screens. On narrow screens it opens as a bottom sheet.
 */
export const showToolsSetStateDialog = (
  element: HTMLElement,
  dialogParams: ToolsSetStateDialogParams,
  dialogAnchor?: Element
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-tools-set-state",
    dialogImport: loadToolsSetStateDialog,
    dialogParams,
    dialogAnchor,
  });
};
