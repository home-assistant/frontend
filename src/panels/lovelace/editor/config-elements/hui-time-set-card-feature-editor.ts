import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../components/ha-form/types";
import type { ValueChangedEvent } from "../../../../types";
import type { TimeSetCardFeatureConfig } from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";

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

  protected render() {
    if (!this._config) {
      return nothing;
    }

    return html`
      <ha-form
        .data=${this._config}
        .schema=${SCHEMA}
        .computeLabel=${this._computeLabelCallback}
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

  private _computeLabelCallback = (schema: SchemaUnion<typeof SCHEMA>) =>
    this._localize(
      `ui.panel.lovelace.editor.features.types.time-set.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-time-set-card-feature-editor": HuiTimeSetCardFeatureEditor;
  }
}
