import { fireEvent } from "../../common/dom/fire_event";
import type { TodoItem } from "../../data/todo";

export interface TodoItemEditDialogParams {
  entity: string;
  item?: TodoItem | Omit<TodoItem, "uid">;
  // Name of the list that was asked for but couldn't add items
  rejectedList?: string;
}

export const loadTodoItemEditDialog = () => import("./dialog-todo-item-editor");

export const showTodoItemEditDialog = (
  element: HTMLElement,
  detailParams: TodoItemEditDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-todo-item-editor",
    dialogImport: loadTodoItemEditDialog,
    dialogParams: detailParams,
  });
};
