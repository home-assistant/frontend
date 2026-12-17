import type { HassEntityState } from "home-assistant-js-websocket";
import type { TodoItem } from "../../data/todo";
import { TodoItemStatus, TodoListEntityFeature } from "../../data/todo";
import { supportsFeature } from "../entity/supports-feature";
import {
  createQueryString,
  decodeQueryParams,
  type QueryParamConfig,
  type QueryParamValues,
  type SearchParamsSource,
} from "./query-params";

export const todoQueryParamConfig = {
  string: ["entity_id", "summary", "description", "due"],
  boolean: [{ key: "add_item", trueValue: "true" }],
} as const satisfies QueryParamConfig;

export type TodoQueryParams = QueryParamValues<typeof todoQueryParamConfig>;

export const decodeTodoQueryParams = (
  searchParams: SearchParamsSource
): TodoQueryParams => decodeQueryParams(searchParams, todoQueryParamConfig);

export const createTodoQueryString = (values: TodoQueryParams): string =>
  createQueryString(values, todoQueryParamConfig);

// A due date as a to-do item stores it: a date, or a date and time with
// optional seconds and offset.
const DUE_PATTERN =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

const isValidDue = (due: string): boolean => {
  if (!DUE_PATTERN.test(due) || Number.isNaN(new Date(due).getTime())) {
    return false;
  }
  // Date rolls a day past the end of the month over, such as 2026-02-30.
  const date = due.slice(0, 10);
  return new Date(`${date}T00:00:00Z`).toISOString().startsWith(date);
};

const dueForList = (
  due: string | undefined,
  stateObj: HassEntityState
): string | undefined => {
  if (!due || !isValidDue(due)) {
    return undefined;
  }
  const supportsDate = supportsFeature(
    stateObj,
    TodoListEntityFeature.SET_DUE_DATE_ON_ITEM
  );
  if (!due.includes("T")) {
    return supportsDate ? due : undefined;
  }
  if (
    supportsFeature(stateObj, TodoListEntityFeature.SET_DUE_DATETIME_ON_ITEM)
  ) {
    return due;
  }
  return supportsDate ? due.slice(0, 10) : undefined;
};

/**
 * The new item an add item link fills in, leaving out a due date that isn't
 * valid and what the list can't store.
 */
export const todoItemFromQueryParams = (
  { summary, description, due }: TodoQueryParams,
  stateObj: HassEntityState
): Omit<TodoItem, "uid"> => ({
  summary: summary ?? "",
  status: TodoItemStatus.NeedsAction,
  description: supportsFeature(
    stateObj,
    TodoListEntityFeature.SET_DESCRIPTION_ON_ITEM
  )
    ? description
    : undefined,
  due: dueForList(due, stateObj),
});
