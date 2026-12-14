import { fireEvent } from "../../../common/dom/fire_event";

export interface AreasAddDialogParams {
  createFloor: () => void;
  createArea: () => void;
}

export const loadAreasAddDialog = () => import("./dialog-areas-add");

export const showAreasAddDialog = (
  element: HTMLElement,
  params: AreasAddDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "ha-dialog-areas-add",
    dialogImport: loadAreasAddDialog,
    dialogParams: params,
  });
};
