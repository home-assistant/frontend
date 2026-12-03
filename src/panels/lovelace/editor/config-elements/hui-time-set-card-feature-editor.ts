import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../components/ha-form/types";
import { TimeFormat } from "../../../../data/translation";
import type { ValueChangedEvent } from "../../../../types";
import type { TimeSetCardFeatureConfig } from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";

type TimeSetCardFeatureFormData = Omit<
  TimeSetCardFeatureConfig,
  "time_format"
> & {
  // Clearing the select leaves it undefined, which also means "auto"
  time_format?: TimeFormat | "auto";
};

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

  private _schema = memoizeOne(
    (localize: LocalizeFunc) =>
      [
        {
          name: "time_format",
          selector: {
            select: {
              mode: "dropdown",
              options: ["auto", ...Object.values(TimeFormat)].map((value) => ({
                value,
                label: localize(
                  `ui.panel.lovelace.editor.features.types.time-set.time_formats.${value}`
                ),
              })),
            },
          },
        },
      ] as const satisfies readonly HaFormSchema[]
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data: TimeSetCardFeatureFormData = {
      ...this._config,
      time_format: this._config.time_format ?? "auto",
    };

    return html`
      <ha-form
        .data=${data}
        .schema=${this._schema(this._localize)}
        .computeLabel=${this._computeLabelCallback}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<TimeSetCardFeatureFormData>) {
    const { time_format, ...rest } = ev.detail.value;

    const config: TimeSetCardFeatureConfig =
      !time_format || time_format === "auto" ? rest : { ...rest, time_format };

    fireEvent(this, "config-changed", { config });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ) =>
    this._localize(
      `ui.panel.lovelace.editor.features.types.time-set.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-time-set-card-feature-editor": HuiTimeSetCardFeatureEditor;
  }
}
