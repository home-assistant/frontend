import type { HassEntityStates } from "home-assistant-js-websocket";
import { customElement } from "lit/decorators";
import { consumeStates } from "../../../common/decorators/consume-context-entry";
import { getTodoLists } from "../../../data/todo";
import { HuiTodoListCard } from "./hui-todo-list-card";

@customElement("hui-shopping-list-card")
class HuiShoppingListCard extends HuiTodoListCard {
  @consumeStates({ filter: (entityId) => entityId.startsWith("todo.") })
  private _todoStates: HassEntityStates = {};

  override checkConfig(): void {
    // skip config check, entity is not required for shopping list card
  }

  override getEntityId(): string | undefined {
    const todoLists = getTodoLists(
      this._todoStates,
      this._entities,
      this._formatters.formatEntityName,
      this._i18n.locale.language
    );
    if (todoLists.length) {
      if (todoLists.length > 1) {
        // find first entity provided by "shopping_list"
        for (const list of todoLists) {
          const entityReg = this._entities[list.entity_id];
          if (entityReg?.platform === "shopping_list") {
            return list.entity_id;
          }
        }
      }
      return todoLists[0].entity_id;
    }
    return undefined;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-shopping-list-card": HuiShoppingListCard;
  }
}
