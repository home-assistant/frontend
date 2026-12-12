import type { HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { assert, assign, boolean, object, optional, string } from "superstruct";
import { mdiGestureTap } from "@mdi/js";
import {
  ITEM_TAP_ACTION_EDIT,
  ITEM_TAP_ACTION_TOGGLE,
} from "../../cards/hui-todo-list-card";
import { isComponentLoaded } from "../../../../common/config/is_component_loaded";
import { consume } from "../../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-alert";
import "../../../../components/ha-form/ha-form";
import { configContext } from "../../../../data/context";
import type { HomeAssistantConfig } from "../../../../types";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import type { TodoListCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import { configElementStyle } from "./config-elements-style";
import { TodoListEntityFeature, TodoSortMode } from "../../../../data/todo";
import { supportsFeature } from "../../../../common/entity/supports-feature";

const ITEM_TAP_ACTIONS = [ITEM_TAP_ACTION_EDIT, ITEM_TAP_ACTION_TOGGLE];

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    title: optional(string()),
    theme: optional(string()),
    entity: optional(string()),
    hide_completed: optional(boolean()),
    hide_create: optional(boolean()),
    hide_section_headers: optional(boolean()),
    show_search: optional(boolean()),
    display_order: optional(string()),
    item_tap_action: optional(string()),
    due_date_period: optional(object()),
  })
);

@customElement("hui-todo-list-card-editor")
export class HuiTodoListEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, boolean>({
    transformer: (value) =>
      !!value?.config && isComponentLoaded(value.config, "todo"),
  })
  private _todoLoaded = false;

  @state() private _config?: TodoListCardConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

  private _schema = memoizeOne(
    (supportsManualSort: boolean) =>
      [
        { name: "title", selector: { text: {} } },
        {
          name: "entity",
          selector: {
            entity: { domain: "todo" },
          },
        },
        { name: "theme", selector: { theme: {} } },
        { name: "hide_completed", selector: { boolean: {} } },
        { name: "hide_create", selector: { boolean: {} } },
        { name: "hide_section_headers", selector: { boolean: {} } },
        { name: "show_search", selector: { boolean: {} } },
        {
          name: "display_order",
          selector: {
            select: {
              translation_key: supportsManualSort
                ? "display_order_manual"
                : "display_order",
              options: Object.values(TodoSortMode),
            },
          },
        },
        {
          name: "due_date_period",
          selector: {
            period: {
              options: [
                "today",
                "tomorrow",
                "this_week",
                "next_week",
                "this_month",
                "next_month",
                "next_7d",
                "next_30d",
                "none",
              ],
            },
          },
        },
        {
          name: "interactions",
          type: "expandable",
          flatten: true,
          iconPath: mdiGestureTap,
          schema: [
            {
              name: "item_tap_action",
              required: true,
              selector: {
                select: {
                  mode: "dropdown",
                  translation_key: "item_tap_action",
                  options: ITEM_TAP_ACTIONS,
                },
              },
            },
          ],
        },
      ] as const satisfies readonly HaFormSchema[]
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.todo-list")
  );

  private _data = memoizeOne((config) => ({
    display_order: "none",
    item_tap_action: "edit",
    ...config,
  }));

  public setConfig(config: TodoListCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);

    return html`
        ${
          !this._todoLoaded
            ? html`
                <ha-alert alert-type="error">
                  ${this._localize(
                    "ui.panel.lovelace.editor.card.shopping-list.integration_not_loaded"
                  )}
                </ha-alert>
              `
            : ""
        }
        <ha-form
          .data=${this._data(this._config)}
          .schema=${this._schema(this._todoListSupportsFeature(TodoListEntityFeature.MOVE_TODO_ITEM))}
          .computeLabel=${translations.computeLabel}
          .computeHelper=${translations.computeHelper}
          .localizeValue=${translations.localizeValue}
          @value-changed=${this._valueChanged}
        ></ha-form>
      </div>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const config = { ...ev.detail.value };
    if (config.item_tap_action === ITEM_TAP_ACTION_EDIT) {
      delete config.item_tap_action;
    }
    fireEvent(this, "config-changed", { config });
  }

  private _todoListSupportsFeature(feature: number): boolean {
    return !!this._stateObj && supportsFeature(this._stateObj, feature);
  }

  static get styles(): CSSResultGroup {
    return configElementStyle;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-todo-list-card-editor": HuiTodoListEditor;
  }
}
