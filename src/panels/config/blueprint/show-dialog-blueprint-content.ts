import { fireEvent } from "../../../common/dom/fire_event";

export interface BlueprintContentDialogParams {
  name: string;
  content: string;
}

export const loadBlueprintContentDialog = () =>
  import("./dialog-blueprint-content");

export const showBlueprintContentDialog = (
  element: HTMLElement,
  dialogParams: BlueprintContentDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-blueprint-content",
    dialogImport: loadBlueprintContentDialog,
    dialogParams,
  });
};
