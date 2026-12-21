import { fireEvent } from "../../common/dom/fire_event";
import type { DataTableColumnContainer } from "./ha-data-table";

export interface DataTableSettingsDialogParams {
  columns: DataTableColumnContainer;
  onUpdate: (
    columnOrder: string[] | undefined,
    hiddenColumns: string[] | undefined
  ) => void;
  /**
   * Called by Restore defaults as well, for settings the dialog doesn't
   * show, such as column widths.
   */
  onRestore?: () => void;
  hiddenColumns?: string[];
  columnOrder?: string[];
}

export const loadDataTableSettingsDialog = () =>
  import("./dialog-data-table-settings");

export const showDataTableSettingsDialog = (
  element: HTMLElement,
  dialogParams: DataTableSettingsDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-data-table-settings",
    dialogImport: loadDataTableSettingsDialog,
    dialogParams,
  });
};
