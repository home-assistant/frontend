import type { HassEntityState } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../components/ha-form/types";
import { getSupportedForecastTypes } from "../../../../data/weather";
import {
  DEFAULT_DAYS_TO_SHOW,
  DEFAULT_HOURS_TO_SHOW,
  resolveForecastResolution,
} from "../../card-features/common/forecast";
import type {
  ForecastResolution,
  LovelaceCardFeatureContext,
  PrecipitationForecastCardFeatureConfig,
} from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";

@customElement("hui-precipitation-forecast-card-feature-editor")
export class HuiPrecipitationForecastCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeEntityState({ entityIdPath: ["context", "entity_id"] })
  private _stateObj?: HassEntityState;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: PrecipitationForecastCardFeatureConfig;

  public setConfig(config: PrecipitationForecastCardFeatureConfig): void {
    this._config = config;
  }

  private _schema = memoizeOne(
    (stateObj: HassEntityState | undefined, localize: LocalizeFunc) => {
      const supportedTypes = stateObj
        ? getSupportedForecastTypes(stateObj)
        : [];
      return [
        {
          name: "forecast_type",
          required: true,
          disabled: supportedTypes.length <= 1,
          selector: {
            select: {
              mode: "dropdown",
              options: (
                ["daily", "twice_daily", "hourly"] as ForecastResolution[]
              ).map((value) => ({
                value,
                label: localize(
                  `ui.panel.lovelace.editor.features.types.precipitation-forecast.forecast_type_options.${value}`
                ),
                disabled: !supportedTypes.includes(value),
              })),
            },
          },
        },
        {
          name: "hours_to_show",
          default: DEFAULT_HOURS_TO_SHOW,
          visible: { field: "forecast_type", value: "hourly" },
          selector: { number: { min: 1, mode: "box" } },
        },
        {
          name: "days_to_show",
          default: DEFAULT_DAYS_TO_SHOW,
          visible: {
            field: "forecast_type",
            operator: "not_eq",
            value: "hourly",
          },
          selector: { number: { min: 1, mode: "box" } },
        },
        {
          name: "precipitation_type",
          required: true,
          selector: {
            select: {
              mode: "dropdown",
              options: [
                {
                  value: "amount",
                  label: localize(
                    "ui.panel.lovelace.editor.features.types.precipitation-forecast.precipitation_type_options.amount"
                  ),
                },
                {
                  value: "probability",
                  label: localize(
                    "ui.panel.lovelace.editor.features.types.precipitation-forecast.precipitation_type_options.probability"
                  ),
                },
              ],
            },
          },
        },
        {
          name: "color",
          selector: {
            ui_color: {
              default_color: "state",
              include_state: true,
            },
          },
        },
        {
          name: "show_labels",
          default: true,
          selector: { boolean: {} },
        },
      ] as const satisfies readonly HaFormSchema[];
    }
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const resolvedType =
      resolveForecastResolution(this._stateObj, this._config.forecast_type) ||
      "daily";
    const isHourly = resolvedType === "hourly";

    const data: PrecipitationForecastCardFeatureConfig = {
      ...this._config,
      forecast_type: resolvedType,
      precipitation_type: this._config.precipitation_type ?? "amount",
      ...(isHourly
        ? { hours_to_show: this._config.hours_to_show ?? DEFAULT_HOURS_TO_SHOW }
        : { days_to_show: this._config.days_to_show ?? DEFAULT_DAYS_TO_SHOW }),
    };

    const schema = this._schema(this._stateObj, this._localize);

    return html`
      <ha-form
        .data=${data}
        .schema=${schema}
        .computeLabel=${this._computeLabelCallback}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    fireEvent(this, "config-changed", { config: ev.detail.value });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ) => {
    switch (schema.name) {
      case "forecast_type":
        return this._localize(
          "ui.panel.lovelace.editor.features.types.precipitation-forecast.forecast_type"
        );
      case "days_to_show":
      case "hours_to_show":
        return this._localize(
          `ui.panel.lovelace.editor.card.generic.${schema.name}`
        );
      case "precipitation_type":
        return this._localize(
          "ui.panel.lovelace.editor.features.types.precipitation-forecast.precipitation_type"
        );
      case "color":
        return this._localize(
          "ui.panel.lovelace.editor.features.types.precipitation-forecast.color"
        );
      case "show_labels":
        return this._localize(
          "ui.panel.lovelace.editor.features.types.precipitation-forecast.show_labels"
        );
      default:
        return "";
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-precipitation-forecast-card-feature-editor": HuiPrecipitationForecastCardFeatureEditor;
  }
}
