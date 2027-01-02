import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import { DEFAULT_HOURS_TO_SHOW } from "../../card-features/hui-trend-graph-card-feature";
import type {
  LovelaceCardFeatureContext,
  TrendGraphCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";

const SCHEMA = [
  {
    name: "hours_to_show",
    default: DEFAULT_HOURS_TO_SHOW,
    selector: { number: { min: 1, mode: "box" } },
  },
  {
    name: "detail",
    selector: { boolean: {} },
  },
  {
    type: "grid",
    name: "limits",
    schema: [
      {
        name: "min",
        selector: { number: { mode: "box", step: "any" } },
      },
      {
        name: "max",
        selector: { number: { mode: "box", step: "any" } },
      },
    ],
  },
] as const satisfies HaFormSchema[];

@customElement("hui-trend-graph-card-feature-editor")
export class HuiTrendGraphCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: TrendGraphCardFeatureConfig;

  public setConfig(config: TrendGraphCardFeatureConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.trend-graph"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = { ...this._config };

    if (!this._config.hours_to_show) {
      data.hours_to_show = DEFAULT_HOURS_TO_SHOW;
    }

    if (this._config.detail === undefined) {
      data.detail = true;
    }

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

  private _valueChanged(ev: CustomEvent): void {
    fireEvent(this, "config-changed", { config: ev.detail.value });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-trend-graph-card-feature-editor": HuiTrendGraphCardFeatureEditor;
  }
}
