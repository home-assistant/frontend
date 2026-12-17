import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import {
  createTodoQueryString,
  decodeTodoQueryParams,
  todoItemFromQueryParams,
} from "../../../src/common/url/todo-query-params";
import { TodoListEntityFeature } from "../../../src/data/todo";

const list = (supportedFeatures: number) =>
  ({
    entity_id: "todo.shopping",
    state: "0",
    attributes: { supported_features: supportedFeatures },
  }) as HassEntityState;

const allFeatures = list(
  // eslint-disable-next-line no-bitwise
  TodoListEntityFeature.CREATE_TODO_ITEM |
    TodoListEntityFeature.SET_DUE_DATE_ON_ITEM |
    TodoListEntityFeature.SET_DUE_DATETIME_ON_ITEM |
    TodoListEntityFeature.SET_DESCRIPTION_ON_ITEM
);

const itemFromUrl = (query: string, stateObj = allFeatures) =>
  todoItemFromQueryParams(decodeTodoQueryParams(query), stateObj);

describe("todo query params", () => {
  it("leaves the new item's fields out of the list's own URL", () => {
    const params = decodeTodoQueryParams(
      "?entity_id=todo.shopping&add_item=true&summary=Milk&description=Oat&due=2026-12-20"
    );
    expect(createTodoQueryString({ entity_id: params.entity_id })).toBe(
      "entity_id=todo.shopping"
    );
  });

  it("fills in the new item from a link", () => {
    expect(
      itemFromUrl("?summary=Milk&description=Oat&due=2026-12-20T15:00")
    ).toEqual({
      summary: "Milk",
      status: "needs_action",
      description: "Oat",
      due: "2026-12-20T15:00",
    });
    expect(itemFromUrl("")).toEqual({
      summary: "",
      status: "needs_action",
      description: undefined,
      due: undefined,
    });
  });

  it("takes due as a to-do item stores it and ignores anything else", () => {
    for (const due of [
      "2026-12-20",
      "2026-12-20T15:00",
      "2026-12-20T15:00:30",
      "2026-12-20T15:00:00+01:00",
      "2026-12-20T15:00:00Z",
    ]) {
      expect(itemFromUrl(`?due=${encodeURIComponent(due)}`).due).toBe(due);
    }
    for (const due of [
      "tomorrow",
      "2026-12-20 15:00",
      "2026-13-01",
      "2026-02-30",
      "2026-12-20T25:00",
      "1797778800",
    ]) {
      expect(itemFromUrl(`?due=${encodeURIComponent(due)}`).due).toBe(
        undefined
      );
    }
  });

  it("leaves out what the list can't store", () => {
    const createOnly = list(TodoListEntityFeature.CREATE_TODO_ITEM);
    expect(
      itemFromUrl("?summary=Milk&description=Oat&due=2026-12-20", createOnly)
    ).toEqual({
      summary: "Milk",
      status: "needs_action",
      description: undefined,
      due: undefined,
    });

    const dateOnly = list(TodoListEntityFeature.SET_DUE_DATE_ON_ITEM);
    expect(itemFromUrl("?due=2026-12-20T15:00", dateOnly).due).toBe(
      "2026-12-20"
    );

    const dateTimeOnly = list(TodoListEntityFeature.SET_DUE_DATETIME_ON_ITEM);
    expect(itemFromUrl("?due=2026-12-20", dateTimeOnly).due).toBe(undefined);
    expect(itemFromUrl("?due=2026-12-20T15:00", dateTimeOnly).due).toBe(
      "2026-12-20T15:00"
    );
  });
});
