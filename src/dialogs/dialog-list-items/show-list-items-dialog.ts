import { fireEvent } from "../../common/dom/fire_event";

export interface ListItem {
  icon?: string;
  iconPath?: string;
  label: string;
  description?: string;
  /** Shows a chevron, for an item that opens something next. */
  next?: boolean;
  /** Runs after the dialog has closed. */
  action: () => unknown;
}

export interface ListItemsDialogParams {
  title?: string;
  items: ListItem[];
  /** Tab and Shift+Tab move between the items instead of leaving the list */
  tabNavigation?: boolean;
}

export const loadListItemsDialog = () => import("./dialog-list-items");

export const showListItemsDialog = (
  element: HTMLElement,
  params: ListItemsDialogParams
) =>
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-list-items",
    dialogImport: loadListItemsDialog,
    dialogParams: params,
  });
