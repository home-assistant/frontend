import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import { severityMap } from "../../card-features/hui-bar-gauge-card-feature";
import type {
  BarGaugeCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";

type BarGaugeColorMode = "color" | "severity" | "segments";

type BarGaugeSegment = NonNullable<
  BarGaugeCardFeatureConfig["segments"]
>[number];

const SCHEMA = [
  {
    name: "min",
    default: 0,
    selector: { number: { mode: "box", step: "any" } },
  },
  {
    name: "max",
    default: 100,
    selector: { number: { mode: "box", step: "any" } },
  },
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
        selector: {
          number: {
            mode: "box",
            step: "any",
            color_swatch: severityMap.green,
          },
        },
      },
      {
        name: "yellow",
        selector: {
          number: {
            mode: "box",
            step: "any",
            color_swatch: severityMap.yellow,
          },
        },
      },
      {
        name: "red",
        selector: {
          number: {
            mode: "box",
            step: "any",
            color_swatch: severityMap.red,
          },
        },
      },
    ],
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-bar-gauge-card-feature-editor")
export class HuiBarGaugeCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: BarGaugeCardFeatureConfig;

  public setConfig(config: BarGaugeCardFeatureConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.bar-gauge"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = {
      color_mode: this._colorMode(this._config),
      ...this._config,
      segments: this._sortSegments(this._config.segments),
    };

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
    `;
  }

  private _sortSegments = memoizeOne(
    (segments?: BarGaugeSegment[]) =>
      segments && [...segments].sort((a, b) => a.from - b.from)
  );

  private _colorMode(config: BarGaugeCardFeatureConfig): BarGaugeColorMode {
    if (config.segments) {
      return "segments";
    }
    if (config.severity) {
      return "severity";
    }
    return "color";
  }

  private _valueChanged(ev: CustomEvent): void {
    const { color_mode, ...config } = ev.detail.value;
    const colorMode: BarGaugeColorMode = color_mode;

    if (colorMode === "severity") {
      config.severity ??= {};
    } else {
      delete config.severity;
    }

    if (colorMode === "segments") {
      config.segments = this._sortSegments(config.segments ?? []);
    } else {
      delete config.segments;
    }

    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-bar-gauge-card-feature-editor": HuiBarGaugeCardFeatureEditor;
  }
}
