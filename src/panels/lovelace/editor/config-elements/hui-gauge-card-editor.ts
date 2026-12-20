import { mdiGestureTap } from "@mdi/js";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  array,
  assert,
  assign,
  boolean,
  number,
  object,
  optional,
  string,
} from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-form/ha-form";
import { NON_NUMERIC_ATTRIBUTES } from "../../../../data/entity/entity_attributes";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import {
  DEFAULT_MAX,
  DEFAULT_MIN,
  severityMap,
} from "../../cards/hui-gauge-card";
import type { GaugeCardConfig, GaugeSegment } from "../../cards/types";
import {
  ACTION_RELATED_CONTEXT,
  type UiAction,
  supportedActions,
} from "../../components/hui-action-editor";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { entityNameStruct } from "../structs/entity-name-struct";

const TAP_ACTIONS: UiAction[] = [
  "more-info",
  "navigate",
  "url",
  "perform-action",
  "assist",
  "none",
];

type GaugeColorMode = "color" | "severity" | "segments";

const gaugeSegmentStruct = object({
  from: number(),
  color: string(),
  label: optional(string()),
});

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    name: optional(entityNameStruct),
    entity: optional(string()),
    attribute: optional(string()),
    unit: optional(string()),
    min: optional(number()),
    max: optional(number()),
    severity: optional(object()),
    color: optional(string()),
    theme: optional(string()),
    needle: optional(boolean()),
    segments: optional(array(gaugeSegmentStruct)),
    tap_action: optional(supportedActions(actionConfigStruct, TAP_ACTIONS)),
    hold_action: optional(supportedActions(actionConfigStruct, TAP_ACTIONS)),
    double_tap_action: optional(
      supportedActions(actionConfigStruct, TAP_ACTIONS)
    ),
  })
);

const SCHEMA = [
  {
    name: "entity",
    selector: {
      entity: {
        domain: ["counter", "input_number", "number", "sensor"],
      },
    },
  },
  {
    name: "attribute",
    selector: {
      attribute: {
        hide_attributes: NON_NUMERIC_ATTRIBUTES,
      },
    },
    context: { filter_entity: "entity" },
  },
  {
    name: "name",
    selector: {
      entity_name: {},
    },
    context: { entity: "entity" },
  },
  { name: "unit", selector: { text: {} } },
  { name: "theme", selector: { theme: {} } },
  {
    name: "",
    type: "grid",
    schema: [
      {
        name: "min",
        default: DEFAULT_MIN,
        selector: { number: { mode: "box", step: "any" } },
      },
      {
        name: "max",
        default: DEFAULT_MAX,
        selector: { number: { mode: "box", step: "any" } },
      },
    ],
  },
  {
    name: "",
    type: "grid",
    schema: [
      { name: "needle", selector: { boolean: {} } },
      {
        name: "color_mode",
        required: true,
        selector: {
          select: {
            mode: "dropdown",
            translation_key: "color_mode",
            options: ["color", "severity", "segments"],
          },
        },
      },
    ],
  },
  {
    name: "color",
    visible: { field: "color_mode", value: "color" },
    selector: {
      ui_color: {
        default_color: "default",
        translation_key: "color",
        extra_options: [
          { value: "default", display_color: severityMap.normal },
        ],
      },
    },
  },
  {
    name: "segments",
    visible: { field: "color_mode", value: "segments" },
    selector: {
      object: {
        multiple: true,
        reorder: false,
        translation_key: "segments",
        color_field: "color",
        fields: {
          from: {
            required: true,
            selector: { number: { mode: "box", step: "any" } },
          },
          color: {
            required: true,
            selector: { ui_color: {} },
          },
          label: {
            selector: { text: {} },
          },
        },
      },
    },
  },
  {
    name: "severity",
    type: "grid",
    visible: { field: "color_mode", value: "severity" },
    schema: [
      {
        name: "green",
        selector: { number: { mode: "box", step: "any" } },
      },
      {
        name: "yellow",
        selector: { number: { mode: "box", step: "any" } },
      },
      {
        name: "red",
        selector: { number: { mode: "box", step: "any" } },
      },
    ],
  },
  {
    name: "interactions",
    type: "expandable",
    flatten: true,
    iconPath: mdiGestureTap,
    schema: [
      {
        name: "tap_action",
        selector: {
          ui_action: {
            actions: TAP_ACTIONS,
            default_action: "more-info",
          },
        },
        context: ACTION_RELATED_CONTEXT,
      },
      {
        name: "",
        type: "optional_actions",
        flatten: true,
        schema: (["hold_action", "double_tap_action"] as const).map(
          (action) => ({
            name: action,
            selector: {
              ui_action: {
                actions: TAP_ACTIONS,
                default_action: "none" as const,
              },
            },
            context: ACTION_RELATED_CONTEXT,
          })
        ),
      },
    ],
  },
] as const;

@customElement("hui-gauge-card-editor")
export class HuiGaugeCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _config?: GaugeCardConfig;

  public setConfig(config: GaugeCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(localize, "ui.panel.lovelace.editor.card.gauge")
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);
    const data = {
      color_mode: this._colorMode(this._config!),
      ...this._config,
      segments: this._sortSegments(this._config!.segments),
    };

    return html`
      <ha-form
        .data=${data}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _sortSegments = memoizeOne(
    (segments?: GaugeSegment[]) =>
      segments && [...segments].sort((a, b) => a.from - b.from)
  );

  private _colorMode(config: GaugeCardConfig): GaugeColorMode {
    if (config.segments) {
      return "segments";
    }
    if (config.severity) {
      return "severity";
    }
    return "color";
  }

  private _valueChanged(ev: CustomEvent): void {
    let config = ev.detail.value;
    const colorMode: GaugeColorMode = config.color_mode;

    if (colorMode === "severity") {
      config = {
        ...config,
        severity: {
          green: config.green || config.severity?.green || 0,
          yellow: config.yellow || config.severity?.yellow || 0,
          red: config.red || config.severity?.red || 0,
        },
      };
    } else {
      delete config.severity;
    }

    if (colorMode === "segments") {
      config.segments = this._sortSegments(config.segments ?? []);
    } else {
      delete config.segments;
    }

    if (colorMode !== "color") {
      delete config.color;
    }

    delete config.color_mode;
    delete config.green;
    delete config.yellow;
    delete config.red;

    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-gauge-card-editor": HuiGaugeCardEditor;
  }
}
