import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  array,
  assert,
  assign,
  boolean,
  defaulted,
  enums,
  object,
  optional,
  string,
  union,
} from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { ValueChangedEvent } from "../../../../types";
import type { ClockCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { TimeFormat } from "../../../../data/translation";
import { getTimezoneOptions } from "../../../../components/ha-timezone-picker";
import {
  CLOCK_CARD_DATE_PARTS,
  CLOCK_CARD_DATE_PRESETS,
  getClockCardDateConfig,
} from "../../cards/clock/clock-date-format";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    title: optional(string()),
    clock_style: optional(enums(["digital", "analog"])),
    clock_size: optional(enums(["small", "medium", "large"])),
    time_format: optional(enums(Object.values(TimeFormat))),
    time_zone: optional(enums(getTimezoneOptions().map((option) => option.id))),
    show_seconds: optional(boolean()),
    no_background: optional(boolean()),
    date_format: optional(
      union([
        enums(CLOCK_CARD_DATE_PRESETS),
        array(enums(CLOCK_CARD_DATE_PARTS)),
      ])
    ),
    // Analog clock options
    border: optional(defaulted(boolean(), false)),
    ticks: optional(
      defaulted(enums(["none", "quarter", "hour", "minute"]), "hour")
    ),
    seconds_motion: optional(
      defaulted(enums(["continuous", "tick"]), "continuous")
    ),
    face_style: optional(
      defaulted(enums(["markers", "numbers_upright", "roman"]), "markers")
    ),
  })
);

const SCHEMA = [
  { name: "title", selector: { text: {} } },
  {
    name: "clock_style",
    selector: {
      select: {
        mode: "box",
        translation_key: "clock_style",
        options: ["digital", "analog"],
      },
    },
  },
  {
    name: "clock_size",
    selector: {
      select: {
        mode: "dropdown",
        translation_key: "clock_size",
        options: ["small", "medium", "large"],
      },
    },
  },
  { name: "show_seconds", selector: { boolean: {} } },
  { name: "no_background", selector: { boolean: {} } },
  {
    name: "date_format",
    required: false,
    selector: {
      ui_clock_date_format: {},
    },
  },
  {
    name: "time_format",
    visible: {
      field: "clock_style",
      value: "digital",
    },
    selector: {
      ui_clock_time_format: {},
    },
  },
  {
    name: "border",
    visible: { field: "clock_style", value: "analog" },
    default: false,
    selector: {
      boolean: {},
    },
  },
  {
    name: "ticks",
    visible: { field: "clock_style", value: "analog" },
    default: "hour",
    selector: {
      select: {
        mode: "dropdown",
        translation_key: "ticks",
        options: ["none", "quarter", "hour", "minute"],
      },
    },
  },
  {
    name: "seconds_motion",
    visible: [
      { field: "clock_style", value: "analog" },
      { field: "show_seconds", value: true },
    ],
    default: "continuous",
    selector: {
      select: {
        mode: "dropdown",
        translation_key: "seconds_motion",
        options: ["continuous", "tick"],
      },
    },
  },
  {
    name: "face_style",
    visible: [
      { field: "clock_style", value: "analog" },
      { field: "ticks", operator: "not_eq", value: "none" },
    ],
    default: "markers",
    selector: {
      select: {
        mode: "dropdown",
        translation_key: "face_style",
        options: ["markers", "numbers_upright", "roman"],
      },
    },
  },
  { name: "time_zone", selector: { timezone: {} } },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-clock-card-editor")
export class HuiClockCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: ClockCardConfig;

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.clock")
  );

  private _data = memoizeOne((config: ClockCardConfig): ClockCardConfig => {
    const dateConfig = getClockCardDateConfig(config);

    const data: ClockCardConfig = {
      ...config,
      clock_style: config.clock_style ?? "digital",
      clock_size: config.clock_size ?? "small",
      show_seconds: config.show_seconds ?? false,
      no_background: config.no_background ?? false,
      // Analog clock options
      border: config.border ?? false,
      ticks: config.ticks ?? "hour",
      face_style: config.face_style ?? "markers",
    };

    if (config.date_format === undefined) {
      data.date_format = dateConfig.parts;
    }

    return data;
  });

  public setConfig(config: ClockCardConfig): void {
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

  private _valueChanged(ev: ValueChangedEvent<ClockCardConfig>): void {
    const config = ev.detail.value;

    if (!config.date_format || config.date_format.length === 0) {
      delete config.date_format;
    }

    if (!config.time_format) {
      delete config.time_format;
    }

    if (config.clock_style === "analog") {
      config.border = config.border ?? false;
      config.ticks = config.ticks ?? "hour";
      config.face_style = config.face_style ?? "markers";
      if (config.show_seconds) {
        config.seconds_motion = config.seconds_motion ?? "continuous";
      } else {
        delete config.seconds_motion;
      }
    } else {
      delete config.border;
      delete config.ticks;
      delete config.face_style;
      delete config.seconds_motion;
    }

    if (config.ticks !== "none") {
      config.face_style = config.face_style ?? "markers";
    } else {
      delete config.face_style;
    }

    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-clock-card-editor": HuiClockCardEditor;
  }
}
