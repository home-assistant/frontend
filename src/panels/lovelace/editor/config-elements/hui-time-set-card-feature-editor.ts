import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { ValueChangedEvent } from "../../../../types";
import type { TimeSetCardFeatureConfig } from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";

const SCHEMA = [
  {
    name: "time_format",
    selector: {
      ui_clock_time_format: {},
    },
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-time-set-card-feature-editor")
export class HuiTimeSetCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: TimeSetCardFeatureConfig;

  public setConfig(config: TimeSetCardFeatureConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.time-set"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${this._config}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<TimeSetCardFeatureConfig>) {
    const { time_format, ...rest } = ev.detail.value;

    const config: TimeSetCardFeatureConfig = time_format
      ? { ...rest, time_format }
      : rest;

    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-time-set-card-feature-editor": HuiTimeSetCardFeatureEditor;
  }
}
