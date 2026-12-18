import { html, nothing, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type {
  TargetHumidityCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import type { LocalizeFunc } from "../../../../common/translations/localize";

const SCHEMA = [
  {
    name: "style",
    selector: {
      select: {
        multiple: false,
        mode: "box",
        translation_key: "style",
        options: ["slider", "buttons"].map((value) => ({
          value,
          image: {
            src: `/static/images/form/feature_style_${value}.svg`,
            src_dark: `/static/images/form/feature_style_${value}_dark.svg`,
            flip_rtl: true,
          },
        })),
      },
    },
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-target-humidity-card-feature-editor")
export class HuiTargetHumidityCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: TargetHumidityCardFeatureConfig;

  public setConfig(config: TargetHumidityCardFeatureConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.target-humidity"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data: TargetHumidityCardFeatureConfig = {
      style: "slider",
      ...this._config,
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

  private _valueChanged(ev: CustomEvent): void {
    fireEvent(this, "config-changed", { config: ev.detail.value });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-target-humidity-card-feature-editor": HuiTargetHumidityCardFeatureEditor;
  }
}
