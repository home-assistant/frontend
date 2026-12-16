import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  array,
  assert,
  assign,
  boolean,
  object,
  optional,
  string,
  union,
  literal,
} from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/entity/ha-entities-picker";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { CalendarCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    title: optional(union([string(), boolean()])),
    initial_view: optional(string()),
    theme: optional(string()),
    show_add_event: optional(boolean()),
    add_event_style: optional(
      union([literal("below"), literal("on_top"), literal("header")])
    ),
    add_event_size: optional(
      union([literal("small"), literal("medium"), literal("large")])
    ),
    entities: array(string()),
  })
);

const views = ["dayGridMonth", "dayGridDay", "listWeek"] as const;

const SCHEMA = [
  {
    name: "",
    type: "grid",
    schema: [
      { name: "title", required: false, selector: { text: {} } },
      {
        name: "initial_view",
        required: false,
        selector: {
          select: {
            translation_key: "initial_view",
            options: [...views],
          },
        },
      },
    ],
  },
  { name: "theme", required: false, selector: { theme: {} } },
  { name: "show_add_event", required: false, selector: { boolean: {} } },
  {
    name: "",
    type: "grid",
    schema: [
      {
        name: "add_event_style",
        default: "below",
        visible: { field: "show_add_event", operator: "eq", value: true },
        required: false,
        selector: {
          select: {
            translation_key: "add_event_style",
            options: ["below", "on_top", "header"],
            mode: "dropdown",
          },
        },
      },
      {
        name: "add_event_size",
        default: "small",
        visible: [
          { field: "show_add_event", operator: "eq", value: true },
          {
            field: "add_event_style",
            operator: "not_eq",
            value: "header",
          },
        ],
        required: false,
        selector: {
          select: {
            translation_key: "add_event_size",
            options: ["small", "medium", "large"],
            mode: "dropdown",
          },
        },
      },
    ],
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-calendar-card-editor")
export class HuiCalendarCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: CalendarCardConfig;

  public setConfig(config: CalendarCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.calendar")
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = { initial_view: "dayGridMonth", ...this._config };
    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${data}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
      <h3>
        ${
          this._localize(
            "ui.panel.lovelace.editor.card.calendar.calendar_entities"
          ) +
          " (" +
          this._localize("ui.panel.lovelace.editor.card.config.required") +
          ")"
        }
      </h3>
      <ha-entities-picker
        .value=${this._config.entities}
        .includeDomains=${["calendar"]}
        @value-changed=${this._entitiesChanged}
      >
      </ha-entities-picker>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const config = ev.detail.value;
    fireEvent(this, "config-changed", { config });
  }

  private _entitiesChanged(ev): void {
    const config = { ...this._config!, entities: ev.detail.value };
    fireEvent(this, "config-changed", { config });
  }

  static styles = css`
    ha-form {
      display: block;
      overflow: auto;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-calendar-card-editor": HuiCalendarCardEditor;
  }
}
