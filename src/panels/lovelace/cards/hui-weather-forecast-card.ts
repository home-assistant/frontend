import { ResizeController } from "@lit-labs/observers/resize-controller";
import type { Connection, HassConfig } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { DragScrollController } from "../../../common/controllers/drag-scroll-controller";
import { formatDateWeekdayShort } from "../../../common/datetime/format_date";
import { formatTime } from "../../../common/datetime/format_time";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityState } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { applyThemesOnElement } from "../../../common/dom/apply_themes_on_element";
import { fireEvent } from "../../../common/dom/fire_event";
import { isValidEntityId } from "../../../common/entity/valid_entity_id";
import { formatNumber } from "../../../common/number/format_number";
import { round } from "../../../common/number/round";
import "../../../components/ha-card";
import "../../../components/ha-svg-icon";
import { SkeletonLoadingController } from "../../../components/skeleton/skeleton-loading-controller";
import {
  configContext,
  connectionContext,
  formattersContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import type {
  ForecastAttribute,
  ForecastEvent,
  ForecastType,
  WeatherEntity,
} from "../../../data/weather";
import {
  WEATHER_TEMPERATURE_ATTRIBUTES,
  getForecast,
  getSecondaryWeatherAttribute,
  getWeatherStateIcon,
  getWeatherUnit,
  getWind,
  subscribeForecast,
  weatherAttrIcons,
  weatherSVGStyles,
} from "../../../data/weather";
import type { Themes } from "../../../data/ws-themes";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantConnection,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../types";
import { actionHandler } from "../common/directives/action-handler-directive";
import { findEntities } from "../common/find-entities";
import { hasAction, hasAnyAction } from "../common/has-action";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type {
  LovelaceCard,
  LovelaceCardEditor,
  LovelaceGridOptions,
} from "../types";
import type { WeatherForecastCardConfig } from "./types";

@customElement("hui-weather-forecast-card")
class HuiWeatherForecastCard extends LitElement implements LovelaceCard {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-weather-forecast-card-editor");
    return document.createElement("hui-weather-forecast-card-editor");
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFallback: string[]
  ): WeatherForecastCardConfig {
    const includeDomains = ["weather"];
    const maxEntities = 1;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFallback,
      includeDomains
    );

    return { type: "weather-forecast", entity: foundEntities[0] || "" };
  }

  @state() private _config?: WeatherForecastCardConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: WeatherEntity;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, Themes>({
    transformer: ({ themes }) => themes,
  })
  private _themes!: Themes;

  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: ({ connection }) => connection,
  })
  private _connection?: Connection;

  @state() private _forecastEvent?: ForecastEvent;

  @state() private _forecastFailed = false;

  /* The entity and forecast type the forecast was asked for */
  private _forecastKey?: string;

  @state() private _subscribed?: Promise<() => void>;

  protected readonly _skeletonLoading = new SkeletonLoadingController(
    this,
    () => this._isForecastLoading()
  );

  private _dragScrollController = new DragScrollController(this, {
    selector: ".forecast",
    enabled: false,
  });

  private _sizeController = new ResizeController(this, {
    callback: (entries) => {
      const result = {
        width: "regular",
        height: "tall",
      };

      const width = entries[0]?.contentRect.width;
      if (width < 180) {
        result.width = "very-very-narrow";
      } else if (width < 300) {
        result.width = "very-narrow";
      } else if (width < 375) {
        result.width = "narrow";
      }

      const height = entries[0]?.contentRect.height;
      if (height < 235) {
        result.height = "short";
      }
      return result;
    },
  });

  private _needForecastSubscription() {
    return (
      this._config!.forecast_type && this._config!.forecast_type !== "legacy"
    );
  }

  /* Waiting for the first forecast of the type the card shows, from a
     request that can be made: the same checks as _subscribeForecastEvents,
     so nothing waits on a request that never starts */
  private _isForecastLoading(): boolean {
    const stateObj = this._stateObj;

    return Boolean(
      this._config &&
      this._config.show_forecast !== false &&
      this._needForecastSubscription() &&
      this._connection &&
      this._hassConfig &&
      isComponentLoaded(this._hassConfig, "weather") &&
      stateObj &&
      stateObj.state !== UNAVAILABLE &&
      this._forecastEvent?.type !== this._config.forecast_type &&
      !this._forecastFailed
    );
  }

  /* Stand-ins for the forecast while it loads, drawn hidden so a skeleton
     over the card takes the space the forecast will */
  private _placeholderForecast(
    type: ForecastType | undefined,
    condition: string,
    count: number
  ): ForecastAttribute[] {
    const step =
      type === "hourly"
        ? 60 * 60 * 1000
        : type === "twice_daily"
          ? 12 * 60 * 60 * 1000
          : 24 * 60 * 60 * 1000;

    const now = Date.now();

    return Array.from({ length: Math.min(count, 72) }, (_, index) => ({
      datetime: new Date(now + index * step).toISOString(),
      condition,
      temperature: 0,
      is_daytime: type === "twice_daily" ? index % 2 === 0 : undefined,
    }));
  }

  private _unsubscribeForecastEvents() {
    if (this._subscribed) {
      this._subscribed.then((unsub) => unsub());
      this._subscribed = undefined;
    }
  }

  private async _subscribeForecastEvents() {
    this._unsubscribeForecastEvents();
    if (
      !this.isConnected ||
      !this._connection ||
      !this._hassConfig ||
      !this._config ||
      !this._needForecastSubscription() ||
      !isComponentLoaded(this._hassConfig, "weather") ||
      !this._stateObj
    ) {
      return;
    }

    // A new request, so its skeleton shows until it answers
    this._forecastFailed = false;

    // Another entity's forecast mustn't show under this one while it loads
    const forecastKey = `${this._config.entity}:${this._config.forecast_type}`;

    if (this._forecastKey !== forecastKey) {
      this._forecastEvent = undefined;
      this._forecastKey = forecastKey;
    }

    const subscription = subscribeForecast(
      this._connection,
      this._config!.entity,
      this._config!.forecast_type as "daily" | "hourly" | "twice_daily",
      (event) => {
        // After this call returns, as a mock such as the demo's can answer
        // before it does, while `subscription` isn't set yet
        queueMicrotask(() => {
          // A request this one replaced may still answer
          if (this._subscribed !== subscription) {
            return;
          }

          this._forecastEvent = event;
          this._forecastFailed = false;
        });
      }
    ).catch((e) => {
      // Only the current request decides, not one it replaced
      if (this._subscribed === subscription) {
        this._forecastFailed = true;
      }
      if (e.code === "invalid_entity_id") {
        setTimeout(() => {
          // Unless a newer request has taken its place meanwhile
          if (this._subscribed === subscription) {
            this._subscribed = undefined;
          }
        }, 2000);
      }
      throw e;
    });

    this._subscribed = subscription;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated && this._config) {
      this._subscribeForecastEvents();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribeForecastEvents();
  }

  public getCardSize(): number {
    let cardSize = 1;
    if (this._config?.show_current !== false) {
      cardSize += 1;
    }
    if (this._config?.show_forecast !== false) {
      cardSize += 1;
    }
    if (this._config?.forecast_type === "daily") {
      cardSize += 1;
    }
    return cardSize;
  }

  public setConfig(config: WeatherForecastCardConfig): void {
    if (!config.entity) {
      throw new Error("Entity must be specified");
    }
    if (!isValidEntityId(config.entity)) {
      throw new Error("Invalid entity");
    }

    this._config = config;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (!this._config) {
      return;
    }

    if (changedProps.has("_config") || !this._subscribed) {
      this._subscribeForecastEvents();
    }

    const oldThemes = changedProps.get("_themes") as Themes | undefined;
    const oldConfig = changedProps.get("_config") as
      WeatherForecastCardConfig | undefined;

    if (
      this._themes &&
      ((changedProps.has("_themes") && !oldThemes) ||
        (changedProps.has("_config") && !oldConfig) ||
        (changedProps.has("_themes") && oldThemes !== this._themes) ||
        (changedProps.has("_config") &&
          oldConfig!.theme !== this._config.theme))
    ) {
      applyThemesOnElement(this, this._themes, this._config.theme);
    }

    const stateObj = this._stateObj;

    this._dragScrollController.enabled = Boolean(
      stateObj &&
      stateObj.state !== UNAVAILABLE &&
      this._config.show_forecast !== false &&
      getForecast(
        stateObj.attributes,
        this._forecastEvent,
        this._config.forecast_type
      )?.forecast?.length
    );
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const stateObj = this._stateObj;

    if (!stateObj) {
      return html`
        <hui-warning>
          ${createEntityNotFoundWarning(this._i18n.localize, this._hassConfig)}
        </hui-warning>
      `;
    }

    if (stateObj.state === UNAVAILABLE) {
      return html`
        <ha-card class="unavailable" @click=${this._handleAction}>
          ${this._i18n.localize(
            "ui.panel.lovelace.warning.entity_unavailable",
            {
              entity: `${this._formatters.formatEntityName(stateObj, this._config.name)} (${this._config.entity})`,
            }
          )}
        </ha-card>
      `;
    }

    const forecastData = getForecast(
      stateObj.attributes,
      this._forecastEvent,
      this._config?.forecast_type
    );

    const itemsToShow = this._config?.forecast_slots ?? 5;

    const forecastLoading = this._isForecastLoading();

    const forecast =
      this._config?.show_forecast !== false && forecastData?.forecast?.length
        ? forecastData.forecast.slice(0, itemsToShow)
        : forecastLoading
          ? this._placeholderForecast(
              this._config.forecast_type,
              stateObj.state,
              itemsToShow
            )
          : undefined;
    const weather = !forecast || this._config?.show_current !== false;

    const forecastType = forecastLoading
      ? this._config.forecast_type
      : forecastData?.type;

    const hourly = forecastType === "hourly";
    const dayNight = forecastType === "twice_daily";
    const compactForecast = this._sizeController.value?.height === "short";
    // Hourly forecasts skip day names, because 0:00 already marks a new day.
    const showInlineDayLabel = compactForecast && dayNight;
    const showDayHeader = !compactForecast && dayNight;
    const todayKey = this._dayKeyFromDate(new Date());
    // A daily forecast that starts today with a temperature already shows
    // today's high and low in its first slot, so the header only shows them
    // otherwise.
    const firstForecast = forecast?.[0];
    const showDefaultSecondaryInfo =
      forecastData?.type !== "daily" ||
      firstForecast?.temperature == null ||
      this._dayKeyFromDate(new Date(firstForecast.datetime)) !== todayKey;

    const weatherStateIcon = getWeatherStateIcon(stateObj.state, this);
    const name = this._formatters.formatEntityName(stateObj, this._config.name);

    const temperatureFractionDigits = this._config.round_temperature
      ? 0
      : undefined;

    const isSecondaryInfoAttributeTemperature =
      this._config?.secondary_info_attribute &&
      WEATHER_TEMPERATURE_ATTRIBUTES.has(this._config.secondary_info_attribute);

    const isSecondaryInfoNumber =
      this._config.secondary_info_attribute &&
      !Number.isNaN(
        +stateObj.attributes[this._config.secondary_info_attribute]
      );

    return html`
      <ha-card
        class=${classMap({
          "no-action": !hasAnyAction(this._config!),
          [this._sizeController.value?.height]: Boolean(
            this._sizeController.value
          ),
          [this._sizeController.value?.width]: Boolean(
            this._sizeController.value
          ),
        })}
        @action=${this._handleAction}
        .actionHandler=${actionHandler({
          hasHold: hasAction(this._config!.hold_action),
          hasDoubleClick: hasAction(this._config!.double_tap_action),
        })}
        tabindex=${ifDefined(
          hasAction(this._config.tap_action) ? "0" : undefined
        )}
      >
        ${
          weather
            ? html`
                <div class="content">
                  <div class="icon-image">
                    ${
                      weatherStateIcon ||
                      html`
                        <ha-state-icon
                          class="weather-icon"
                          .stateObj=${stateObj}
                        ></ha-state-icon>
                      `
                    }
                  </div>
                  <div class="info">
                    <div class="name-state">
                      <div class="state">
                        ${this._formatters.formatEntityState(stateObj)}
                      </div>
                      <div class="name" .title=${name}>${name}</div>
                    </div>
                    <div class="temp-attribute">
                      <div class="temp">
                        ${
                          stateObj.attributes.temperature !== undefined &&
                          stateObj.attributes.temperature !== null
                            ? html`
                                ${formatNumber(
                                  stateObj.attributes.temperature,
                                  this._i18n.locale,
                                  {
                                    maximumFractionDigits:
                                      temperatureFractionDigits,
                                  }
                                )}&nbsp;<span
                                  >${getWeatherUnit(
                                    this._hassConfig,
                                    stateObj,
                                    "temperature"
                                  )}</span
                                >
                              `
                            : html`&nbsp;`
                        }
                      </div>
                      <div class="attribute">
                        ${
                          this._config.secondary_info_attribute !== undefined
                            ? html`
                                ${
                                  this._config.secondary_info_attribute in
                                  weatherAttrIcons
                                    ? html`
                                        <ha-svg-icon
                                          class="attr-icon"
                                          .path=${
                                            weatherAttrIcons[
                                              this._config
                                                .secondary_info_attribute
                                            ]
                                          }
                                        ></ha-svg-icon>
                                      `
                                    : this._i18n.localize(
                                        `ui.card.weather.attributes.${this._config.secondary_info_attribute}`
                                      )
                                }
                                ${
                                  this._config.secondary_info_attribute ===
                                  "wind_speed"
                                    ? getWind(
                                        this._formatters
                                          .formatEntityAttributeValue,
                                        this._i18n.localize,
                                        stateObj,
                                        stateObj.attributes.wind_speed,
                                        stateObj.attributes.wind_bearing
                                      )
                                    : html`
                                        ${this._formatters.formatEntityAttributeValue(
                                          stateObj,
                                          this._config.secondary_info_attribute,
                                          temperatureFractionDigits === 0 &&
                                            isSecondaryInfoNumber &&
                                            isSecondaryInfoAttributeTemperature
                                            ? round(
                                                stateObj.attributes[
                                                  this._config
                                                    .secondary_info_attribute
                                                ],
                                                temperatureFractionDigits
                                              )
                                            : undefined
                                        )}
                                      `
                                }
                              `
                            : showDefaultSecondaryInfo
                              ? getSecondaryWeatherAttribute(
                                  this._formatters.formatEntityAttributeValue,
                                  this._i18n.localize,
                                  stateObj,
                                  forecast!,
                                  temperatureFractionDigits
                                )
                              : nothing
                        }
                      </div>
                    </div>
                  </div>
                </div>
              `
            : ""
        }
        ${
          forecast
            ? html`
                <div
                  class=${classMap({
                    forecast: true,
                    compact: compactForecast,
                    dragging: this._dragScrollController.scrolling,
                  })}
                  style=${ifDefined(forecastLoading ? "opacity: 0" : undefined)}
                  aria-hidden=${ifDefined(forecastLoading ? "true" : undefined)}
                >
                  ${
                    showDayHeader
                      ? this._groupForecastByDay(forecast).map(
                          (dayForecast) => {
                            const firstItem = dayForecast[0];
                            const dayHeader = firstItem
                              ? formatDateWeekdayShort(
                                  new Date(firstItem.datetime),
                                  this._i18n.locale,
                                  this._hassConfig
                                )
                              : undefined;
                            const firstRenderableIndex = dayForecast.findIndex(
                              (item) =>
                                this._showValue(item.templow) ||
                                this._showValue(item.temperature)
                            );

                            return html`
                              <div class="forecast-day">
                                <div class="forecast-day-content">
                                  ${dayForecast.map((item, index) =>
                                    this._renderForecastItem(
                                      item,
                                      hourly,
                                      dayNight,
                                      showDayHeader,
                                      temperatureFractionDigits,
                                      index === firstRenderableIndex
                                        ? dayHeader
                                        : undefined
                                    )
                                  )}
                                </div>
                              </div>
                            `;
                          }
                        )
                      : forecast.map(
                          (item, index) => html`
                            ${
                              showInlineDayLabel
                                ? this._renderInlineDayGroupLabel(
                                    item,
                                    index,
                                    forecast,
                                    todayKey
                                  )
                                : nothing
                            }
                            ${this._renderForecastItem(
                              item,
                              hourly,
                              dayNight,
                              showDayHeader,
                              temperatureFractionDigits
                            )}
                          `
                        )
                  }
                </div>
              `
            : ""
        }
      </ha-card>
    `;
  }

  private _handleAction(ev: ActionHandlerEvent) {
    if (this._isForecastInteraction(ev)) {
      return;
    }

    fireEvent(this, "hass-action", {
      config: this._config!,
      action: ev.detail.action,
    });
  }

  private _isForecastInteraction(ev: Event): boolean {
    return (
      (this._dragScrollController.scrolled ||
        this._dragScrollController.scrolling) &&
      ev
        .composedPath()
        .some(
          (node) =>
            node instanceof HTMLElement && node.classList.contains("forecast")
        )
    );
  }

  private _groupForecastByDay(forecast: ForecastAttribute[]) {
    const grouped = new Map<string, ForecastAttribute[]>();

    forecast.forEach((item) => {
      const date = new Date(item.datetime);
      const dateKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

      if (!grouped.has(dateKey)) {
        grouped.set(dateKey, []);
      }

      grouped.get(dateKey)!.push(item);
    });

    return Array.from(grouped.values());
  }

  private _renderInlineDayGroupLabel(
    item: ForecastAttribute,
    index: number,
    forecast: ForecastAttribute[],
    todayKey: string
  ) {
    const previousItem = forecast[index - 1];
    const itemDayKey = this._dayKeyForForecast(item);
    const dayChanged =
      !previousItem || itemDayKey !== this._dayKeyForForecast(previousItem);

    if (!dayChanged || itemDayKey === todayKey) {
      return nothing;
    }

    return html`
      <div class="forecast-item label-only">
        <div class="forecast-item-label">
          ${this._dayLabelForForecast(item)}
        </div>
      </div>
    `;
  }

  private _renderForecastItem(
    item: ForecastAttribute,
    hourly: boolean,
    dayNight: boolean,
    showDayHeader: boolean,
    temperatureFractionDigits: number | undefined,
    dayHeader?: string
  ) {
    if (!this._showValue(item.templow) && !this._showValue(item.temperature)) {
      return nothing;
    }

    return html`
      <div class="forecast-item">
        ${
          showDayHeader
            ? html`
                <div class="forecast-day-header-slot">
                  ${
                    dayHeader
                      ? html`<div class="forecast-day-header">
                          ${dayHeader}
                        </div>`
                      : nothing
                  }
                </div>
              `
            : nothing
        }
        <div class="forecast-item-label ${showDayHeader ? "" : "no-header"}">
          ${
            dayNight
              ? html`<div class="daynight">
                  ${
                    item.is_daytime !== false
                      ? this._i18n.localize("ui.card.weather.day")
                      : this._i18n.localize("ui.card.weather.night")
                  }
                </div>`
              : hourly
                ? formatTime(
                    new Date(item.datetime),
                    this._i18n.locale,
                    this._hassConfig
                  )
                : formatDateWeekdayShort(
                    new Date(item.datetime),
                    this._i18n.locale,
                    this._hassConfig
                  )
          }
        </div>
        ${
          this._showValue(item.condition)
            ? html`
                <div class="forecast-image-icon">
                  ${getWeatherStateIcon(
                    item.condition!,
                    this,
                    !(item.is_daytime || item.is_daytime === undefined)
                  )}
                </div>
              `
            : nothing
        }
        <div class="temp">
          ${
            this._showValue(item.temperature)
              ? html`${formatNumber(item.temperature, this._i18n.locale, {
                  maximumFractionDigits: temperatureFractionDigits,
                })}°`
              : "—"
          }
        </div>
        <div class="templow">
          ${
            this._showValue(item.templow)
              ? html`${formatNumber(item.templow!, this._i18n.locale, {
                  maximumFractionDigits: temperatureFractionDigits,
                })}°`
              : hourly
                ? nothing
                : "—"
          }
        </div>
      </div>
    `;
  }

  private _dayLabelForForecast(item: ForecastAttribute) {
    return formatDateWeekdayShort(
      new Date(item.datetime),
      this._i18n.locale,
      this._hassConfig
    );
  }

  private _dayKeyForForecast(item: ForecastAttribute) {
    return this._dayKeyFromDate(new Date(item.datetime));
  }

  private _dayKeyFromDate(date: Date) {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  }

  private _showValue(item?: any): boolean {
    return typeof item !== "undefined" && item !== null;
  }

  public getGridOptions(): LovelaceGridOptions {
    const showCurrent = this._config?.show_current !== false;
    const showForecast = this._config?.show_forecast !== false;

    let rows = 1;
    let min_rows = 1;
    if (showCurrent) {
      rows += 1;
      min_rows += 1;
    }
    if (showForecast) {
      rows += 1;
      min_rows += 1;
      if (this._config?.forecast_type === "daily") {
        rows += 1;
      }
    }

    return {
      columns: 12,
      rows: rows,
      min_columns: showCurrent && showForecast ? 5 : 4,
      min_rows: min_rows,
    };
  }

  static get styles(): CSSResultGroup {
    return [
      weatherSVGStyles,
      css`
        :host {
          position: relative;
          display: block;
          height: 100%;
        }
        ha-card {
          cursor: pointer;
          outline: none;
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: center;
          box-sizing: border-box;
          padding: 16px 0;
        }

        ha-card.no-action {
          cursor: default;
        }

        .content {
          display: flex;
          flex-wrap: nowrap;
          justify-content: space-between;
          align-items: center;
          padding: 0 16px;
        }

        .content + .forecast {
          padding-top: 16px;
        }

        .icon-image {
          display: flex;
          align-items: center;
          min-width: 64px;
          margin-right: 16px;
          margin-inline-end: 16px;
          margin-inline-start: initial;
        }

        .icon-image > * {
          flex: 0 0 64px;
          height: 64px;
        }

        .weather-icon {
          --mdc-icon-size: 64px;
        }

        .info {
          display: flex;
          justify-content: space-between;
          flex-grow: 1;
          overflow: hidden;
        }

        .temp-attribute {
          text-align: var(--float-end);
        }

        .temp-attribute .temp {
          direction: ltr;
        }

        .temp-attribute .temp span {
          position: relative;
          font-size: var(--ha-font-size-2xl);
          top: 1px;
          vertical-align: top;
        }

        .state,
        .temp-attribute .temp {
          font-size: var(--ha-font-size-3xl);
          line-height: var(--ha-line-height-condensed);
        }

        .name,
        .attribute {
          font-size: var(--ha-font-size-m);
          line-height: var(--ha-line-height-condensed);
        }

        .name-state {
          overflow: hidden;
          padding-right: 12px;
          padding-inline-end: 12px;
          padding-inline-start: initial;
          width: 100%;
        }

        .name,
        .state {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .attribute {
          white-space: nowrap;
          direction: ltr;
        }

        .forecast {
          display: flex;
          justify-content: space-around;
          padding: 0 16px;
          max-width: 100%;
          overflow-x: auto;
          overflow-y: hidden;
          scrollbar-color: var(--scrollbar-thumb-color) transparent;
          scrollbar-width: none;
          mask-image: linear-gradient(
            90deg,
            transparent 0%,
            black 16px,
            black calc(100% - 16px),
            transparent 100%
          );
          user-select: none;
          cursor: grab;
        }

        .forecast.dragging {
          cursor: grabbing;
        }

        .forecast.dragging * {
          pointer-events: none;
        }

        .forecast.compact {
          --forecast-icon-size: 32px;
        }

        .forecast::-webkit-scrollbar {
          display: none;
        }

        .forecast > div {
          text-align: center;
          min-width: 48px;
          flex: 0 0 auto;
        }

        .forecast-day {
          display: flex;
          flex-direction: column;
          flex: 0 0 auto;
        }

        .forecast-day-header-slot {
          min-height: calc(var(--ha-font-size-s) + var(--ha-space-1));
        }

        .forecast-day-header {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
          font-weight: var(--ha-font-weight-bold);
          line-height: 1;
          white-space: nowrap;
          padding-bottom: var(--ha-space-1);
        }

        .forecast-day-content {
          display: flex;
        }

        .forecast-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          min-width: 48px;
          padding: 0 8px;
          flex: 0 0 auto;
          gap: var(--ha-space-1);
        }

        .forecast-item.label-only {
          justify-content: flex-start;
        }

        .forecast-item.label-only .forecast-item-label {
          font-weight: var(--ha-font-weight-bold);
        }

        .forecast-item-label,
        .forecast .temp {
          line-height: 1;
          white-space: nowrap;
        }

        .forecast-item-label {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
        }

        .forecast .icon,
        .forecast .temp {
          margin: 0;
        }

        .forecast .temp {
          font-size: var(--ha-font-size-l);
        }

        .forecast-image-icon {
          padding-top: 6px;
          padding-bottom: 6px;
          display: flex;
          justify-content: center;
        }

        .forecast-image-icon > * {
          width: var(--forecast-icon-size, 40px);
          height: var(--forecast-icon-size, 40px);
          --mdc-icon-size: var(--forecast-icon-size, 40px);
        }

        .forecast-icon {
          --mdc-icon-size: 40px;
        }

        .attr-icon {
          --mdc-icon-size: 20px;
        }

        .attribute,
        .templow,
        .daynight,
        .name {
          color: var(--secondary-text-color);
        }

        .unavailable {
          min-height: 100px;
          display: flex;
          justify-content: center;
          align-items: center;
          font-size: var(--ha-font-size-l);
          padding: 10px 20px;
          text-align: center;
        }

        /* ============= NARROW ============= */

        [class*="narrow"] .icon-image {
          min-width: 52px;
        }

        [class*="narrow"] .weather-image {
          flex: 0 0 52px;
          width: 52px;
        }

        [class*="narrow"] .icon-image .weather-icon {
          --mdc-icon-size: 52px;
        }

        [class*="narrow"] .state,
        [class*="narrow"] .temp-attribute .temp {
          font-size: var(--ha-font-size-xl);
        }

        [class*="narrow"] .temp span {
          top: 1px;
          font-size: var(--ha-font-size-l);
        }

        /* ============= VERY NARROW ============= */

        [class*="very-narrow"] .name,
        [class*="very-narrow"] .attribute {
          display: none;
        }

        [class*="very-narrow"] .info {
          flex-direction: column;
          align-items: flex-start;
        }

        [class*="very-narrow"] .name-state {
          padding-right: 0;
          padding-inline-end: 0;
          padding-inline-start: initial;
        }

        /* ============= VERY VERY NARROW ============= */

        [class*="very-very-narrow"] .info {
          padding-top: 4px;
          align-items: center;
        }

        [class*="very-very-narrow"] .content {
          flex-wrap: wrap;
          justify-content: center;
          flex-direction: column;
        }

        [class*="very-very-narrow"] .icon-image {
          min-width: 48px;
        }

        [class*="very-very-narrow"] .icon-image > * {
          flex: 0 0 48px;
          height: 48px;
        }

        [class*="very-very-narrow"] .content + .forecast {
          padding-top: 8px;
        }

        [class*="very-very-narrow"] .icon-image {
          margin-right: 0;
          margin-inline-end: 0;
          margin-inline-start: initial;
        }

        /* ============= SHORT ============= */

        .short .state,
        .short .temp-attribute .temp {
          font-size: 24px;
          line-height: var(--ha-line-height-condensed);
        }

        .short .content + .forecast {
          padding-top: 12px;
        }

        .short .icon-image {
          min-width: 48px;
        }

        .short .icon-image > * {
          flex: 0 0 48px;
          height: 48px;
        }

        .short .forecast-image-icon {
          padding-top: 4px;
          padding-bottom: 4px;
        }

        .short .forecast-image-icon > * {
          width: 32px;
          height: 32px;
          --mdc-icon-size: 32px;
        }

        .short .forecast-icon {
          --mdc-icon-size: 32px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-weather-forecast-card": HuiWeatherForecastCard;
  }
}
