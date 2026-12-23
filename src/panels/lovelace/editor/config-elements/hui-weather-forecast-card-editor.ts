import { mdiGestureTap } from "@mdi/js";
import type { PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import {
  assert,
  assign,
  boolean,
  number,
  object,
  optional,
  string,
} from "superstruct";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import { supportsFeature } from "../../../../common/entity/supports-feature";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import { UNAVAILABLE } from "../../../../data/entity/entity";
import type { ForecastType, WeatherEntity } from "../../../../data/weather";
import { WeatherEntityFeature } from "../../../../data/weather";
import type { WeatherForecastCardConfig } from "../../cards/types";
import type { LovelaceCardEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import { ACTION_RELATED_CONTEXT } from "../../components/hui-action-editor";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { entityNameStruct } from "../structs/entity-name-struct";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    entity: optional(string()),
    name: optional(entityNameStruct),
    theme: optional(string()),
    show_current: optional(boolean()),
    show_forecast: optional(boolean()),
    forecast_type: optional(string()),
    forecast_slots: optional(number()),
    secondary_info_attribute: optional(string()),
    round_temperature: optional(boolean()),
    tap_action: optional(actionConfigStruct),
    hold_action: optional(actionConfigStruct),
    double_tap_action: optional(actionConfigStruct),
  })
);

@customElement("hui-weather-forecast-card-editor")
export class HuiWeatherForecastCardEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: WeatherEntity | null;

  @state() private _config?: WeatherForecastCardConfig;

  public setConfig(config: WeatherForecastCardConfig): void {
    assert(config, cardConfigStruct);
    this._config = config;
  }

  protected updated(changedProps: PropertyValues): void {
    if (
      this._config &&
      (changedProps.has("_config") ||
        (changedProps.has("_stateObj") && !changedProps.get("_stateObj")))
    ) {
      this._resetUnsupportedForecast(this._config);
    }
  }

  private _resetUnsupportedForecast(config: WeatherForecastCardConfig): void {
    if (
      /* cannot show forecast in case it is unavailable on the entity */
      (config.show_forecast !== false && this._hasForecast === false) ||
      /* cannot hide both weather and forecast, need one of them */
      (config.show_current === false && config.show_forecast === false)
    ) {
      /* reset to sane default, show weather, but hide forecast */
      fireEvent(this, "config-changed", {
        config: { ...config, show_current: true, show_forecast: false },
      });
      return;
    }
    if (!this._stateObj) {
      return;
    }
    if (
      !config.forecast_type ||
      (config.forecast_type === "legacy" && this._modernForecastSupported()) ||
      !this._forecastSupported(config.forecast_type)
    ) {
      let forecastType: string | undefined;
      if (this._forecastSupported("daily")) {
        forecastType = "daily";
      } else if (this._forecastSupported("hourly")) {
        forecastType = "hourly";
      } else if (this._forecastSupported("twice_daily")) {
        forecastType = "twice_daily";
      } else if (this._forecastSupported("legacy")) {
        forecastType = "legacy";
      }
      fireEvent(this, "config-changed", {
        config: { ...config, forecast_type: forecastType },
      });
    }
  }

  private get _hasForecast(): boolean | undefined {
    const stateObj = this._stateObj;
    if (stateObj && stateObj.state !== UNAVAILABLE) {
      return !!(
        stateObj.attributes.forecast?.length ||
        stateObj.attributes.supported_features
      );
    }
    return undefined;
  }

  private _forecastSupported(forecastType: ForecastType): boolean {
    const stateObj = this._stateObj;
    if (!stateObj) {
      return false;
    }
    if (forecastType === "legacy") {
      return !!stateObj.attributes.forecast?.length;
    }
    if (forecastType === "daily") {
      return supportsFeature(stateObj, WeatherEntityFeature.FORECAST_DAILY);
    }
    if (forecastType === "hourly") {
      return supportsFeature(stateObj, WeatherEntityFeature.FORECAST_HOURLY);
    }
    if (forecastType === "twice_daily") {
      return supportsFeature(
        stateObj,
        WeatherEntityFeature.FORECAST_TWICE_DAILY
      );
    }
    return false;
  }

  private _modernForecastSupported(): boolean {
    return (
      this._forecastSupported("daily") ||
      this._forecastSupported("hourly") ||
      this._forecastSupported("twice_daily")
    );
  }

  private _schema = memoizeOne(
    (
      hasForecastLegacy?: boolean,
      hasForecastDaily?: boolean,
      hasForecastHourly?: boolean,
      hasForecastTwiceDaily?: boolean
    ) =>
      [
        {
          name: "entity",
          required: true,
          selector: { entity: { domain: "weather" } },
        },
        {
          name: "name",
          selector: {
            entity_name: {},
          },
          context: { entity: "entity" },
        },
        {
          name: "round_temperature",
          selector: { boolean: {} },
        },
        {
          name: "",
          type: "grid",
          schema: [
            {
              name: "secondary_info_attribute",
              selector: { attribute: {} },
              context: { filter_entity: "entity" },
            },
            { name: "theme", selector: { theme: {} } },
          ],
        },
        ...(hasForecastDaily || hasForecastHourly || hasForecastTwiceDaily
          ? ([
              {
                name: "forecast_type",
                selector: {
                  select: {
                    translation_key: "forecast_type",
                    options: [
                      ...(hasForecastDaily ? ["daily"] : []),
                      ...(hasForecastHourly ? ["hourly"] : []),
                      ...(hasForecastTwiceDaily ? ["twice_daily"] : []),
                    ],
                  },
                },
              },
            ] as const)
          : []),
        ...(hasForecastDaily ||
        hasForecastHourly ||
        hasForecastTwiceDaily ||
        hasForecastLegacy
          ? ([
              {
                name: "forecast",
                default: "show_both",
                selector: {
                  select: {
                    translation_key: "forecast",
                    options: ["show_both", "show_current", "show_forecast"],
                  },
                },
              },
              {
                name: "forecast_slots",
                selector: { number: { min: 1, max: 72 } },
                default: 5,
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
                            default_action: "none" as const,
                          },
                        },
                        context: ACTION_RELATED_CONTEXT,
                      })
                    ),
                  },
                ],
              },
            ] as const)
          : []),
      ] as const satisfies readonly HaFormSchema[]
  );

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.card.weather-forecast"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const schema = this._schema(
      this._forecastSupported("legacy"),
      this._forecastSupported("daily"),
      this._forecastSupported("hourly"),
      this._forecastSupported("twice_daily")
    );

    const data: WeatherForecastCardConfig = {
      show_current: true,
      show_forecast: this._hasForecast,
      ...this._config,
    };

    data.forecast =
      data.show_current && data.show_forecast
        ? "show_both"
        : data.show_current
          ? "show_current"
          : "show_forecast";

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${data}
        .schema=${schema}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const config = ev.detail.value;
    if (config.forecast === "show_both") {
      config.show_current = true;
      config.show_forecast = true;
    } else if (config.forecast === "show_current") {
      config.show_current = true;
      config.show_forecast = false;
    } else {
      config.show_current = false;
      config.show_forecast = true;
    }

    delete config.forecast;
    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-weather-forecast-card-editor": HuiWeatherForecastCardEditor;
  }
}
