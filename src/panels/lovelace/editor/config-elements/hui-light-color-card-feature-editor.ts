import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import {
  DEFAULT_LIGHT_COLOR_CONTROLS,
  LIGHT_COLOR_CONTROLS,
  type LightColorCardFeatureConfig,
  type LovelaceCardFeatureContext,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";

const SCHEMA = [
  {
    name: "controls",
    selector: {
      select: {
        multiple: false,
        mode: "box",
        translation_key: "controls",
        options: LIGHT_COLOR_CONTROLS.map((control) => ({
          value: control,
          image: {
            src: `/static/images/form/feature_light_color_${control}.svg`,
            src_dark: `/static/images/form/feature_light_color_${control}_dark.svg`,
            flip_rtl: true,
          },
        })),
      },
    },
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-light-color-card-feature-editor")
export class HuiLightColorCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: LightColorCardFeatureConfig;

  public setConfig(config: LightColorCardFeatureConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.light-color"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data: LightColorCardFeatureConfig = {
      controls: DEFAULT_LIGHT_COLOR_CONTROLS,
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
    "hui-light-color-card-feature-editor": HuiLightColorCardFeatureEditor;
  }
}
