import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  array,
  assert,
  assign,
  boolean,
  enums,
  object,
  optional,
  string,
  union,
} from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { ValueChangedEvent } from "../../../../types";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import type { DateCardConfig } from "../../cards/types";
import {
  CLOCK_CARD_DATE_PARTS,
  CLOCK_CARD_DATE_PRESETS,
} from "../../cards/clock/clock-date-format";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { getTimezoneOptions } from "../../../../components/ha-timezone-picker";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    title: optional(string()),
    date_size: optional(enums(["small", "medium", "large"] as const)),
    date_format: optional(
      union([
        enums(CLOCK_CARD_DATE_PRESETS),
        array(enums(CLOCK_CARD_DATE_PARTS)),
      ])
    ),
    time_zone: optional(enums(getTimezoneOptions().map((option) => option.id))),
    no_background: optional(boolean()),
  })
);

const SCHEMA = [
  { name: "title", selector: { text: {} } },
  {
    name: "date_size",
    selector: {
      select: {
        mode: "dropdown",
        translation_key: "date_size",
        options: ["small", "medium", "large"],
      },
    },
  },
  {
    name: "date_format",
    required: false,
    selector: {
      ui_clock_date_format: {},
    },
  },
  { name: "no_background", selector: { boolean: {} } },
  { name: "time_zone", selector: { timezone: {} } },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-date-card-editor")
export class HuiDateCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: DateCardConfig;

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.date")
  );

  private _data = memoizeOne((config: DateCardConfig): DateCardConfig => ({
    date_size: "small",
    no_background: false,
    date_format: [],
    ...config,
  }));

  public setConfig(config: DateCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${this._data(this._config)}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<DateCardConfig>): void {
    const config = ev.detail.value;

    if (!config.date_format || config.date_format.length === 0) {
      delete config.date_format;
    }

    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-date-card-editor": HuiDateCardEditor;
  }
}
