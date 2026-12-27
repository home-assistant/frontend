import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-alert";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type {
  LovelaceCardFeatureContext,
  TimerPresetsCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";

type TimerPresetsStyle = "buttons" | "dropdown";

// Buttons render a row of preset buttons; `feature_style_buttons` is the number stepper.
const TIMER_PRESETS_STYLE_IMAGES: Record<TimerPresetsStyle, string> = {
  buttons: "segments",
  dropdown: "dropdown",
};

const SCHEMA = [
  {
    name: "style",
    selector: {
      select: {
        multiple: false,
        mode: "box",
        translation_key: "style",
        options: (["buttons", "dropdown"] as const).map((style) => ({
          value: style,
          image: {
            src: `/static/images/form/feature_style_${TIMER_PRESETS_STYLE_IMAGES[style]}.svg`,
            src_dark: `/static/images/form/feature_style_${TIMER_PRESETS_STYLE_IMAGES[style]}_dark.svg`,
            flip_rtl: true,
          },
        })),
      },
    },
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-timer-presets-card-feature-editor")
export class HuiTimerPresetsCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: TimerPresetsCardFeatureConfig;

  public setConfig(config: TimerPresetsCardFeatureConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.timer-presets"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data: TimerPresetsCardFeatureConfig = {
      style: "buttons",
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
        @value-changed=${this._formChanged}
      ></ha-form>
      <ha-alert alert-type="info">
        ${this._localize(
          "ui.panel.lovelace.editor.features.types.timer-presets.description"
        )}
      </ha-alert>
    `;
  }

  private _formChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    fireEvent(this, "config-changed", { config: ev.detail.value });
  }

  static styles = css`
    ha-form {
      display: block;
      margin-bottom: var(--ha-space-4);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-timer-presets-card-feature-editor": HuiTimerPresetsCardFeatureEditor;
  }
}
