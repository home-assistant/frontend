import { describe, expect, it } from "vitest";
import {
  createTodoQueryString,
  decodeTodoQueryParams,
} from "../../../src/common/url/todo-query-params";

describe("todo query params", () => {
  it("leaves the new item's fields out of the list's own URL", () => {
    const params = decodeTodoQueryParams(
      "?entity_id=todo.shopping&add_item=true&summary=Milk&description=Oat&due=2026-12-20"
    );
    expect(createTodoQueryString({ entity_id: params.entity_id })).toBe(
      "entity_id=todo.shopping"
    );
  });
});
