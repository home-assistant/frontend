import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import {
  TodoListEntityFeature,
  todoItemFromQueryParams,
} from "../../src/data/todo";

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

describe("todoItemFromQueryParams", () => {
  it("fills in the new item from a link", () => {
    expect(
      todoItemFromQueryParams(
        { summary: "Milk", description: "Oat", due: "2026-12-20T15:00" },
        allFeatures
      )
    ).toEqual({
      summary: "Milk",
      status: "needs_action",
      description: "Oat",
      due: "2026-12-20T15:00",
    });
    expect(todoItemFromQueryParams({}, allFeatures)).toEqual({
      summary: "",
      status: "needs_action",
      description: undefined,
      due: undefined,
    });
  });

  it("leaves out a due date that isn't valid", () => {
    expect(
      todoItemFromQueryParams({ due: "2026-02-30" }, allFeatures).due
    ).toBe(undefined);
  });

  it("leaves out what the list can't store", () => {
    const createOnly = list(TodoListEntityFeature.CREATE_TODO_ITEM);
    expect(
      todoItemFromQueryParams(
        { summary: "Milk", description: "Oat", due: "2026-12-20" },
        createOnly
      )
    ).toEqual({
      summary: "Milk",
      status: "needs_action",
      description: undefined,
      due: undefined,
    });

    const dateOnly = list(TodoListEntityFeature.SET_DUE_DATE_ON_ITEM);
    expect(
      todoItemFromQueryParams({ due: "2026-12-20T15:00" }, dateOnly).due
    ).toBe("2026-12-20");

    const dateTimeOnly = list(TodoListEntityFeature.SET_DUE_DATETIME_ON_ITEM);
    expect(
      todoItemFromQueryParams({ due: "2026-12-20" }, dateTimeOnly).due
    ).toBe(undefined);
    expect(
      todoItemFromQueryParams({ due: "2026-12-20T15:00" }, dateTimeOnly).due
    ).toBe("2026-12-20T15:00");
  });
});
