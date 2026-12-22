import { endOfToday, startOfToday } from "date-fns";
import type { HassConfig } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { keyed } from "lit/directives/keyed";
import memoizeOne from "memoize-one";
import type { BarSeriesOption } from "echarts/charts";
import type { TopLevelFormatterParams } from "echarts/types/dist/shared";
import { consume } from "../../../../common/decorators/consume";
import "../../../../components/ha-card";
import "../../../../components/chart/ha-chart-base";
import {
  configContext,
  entityStatesHubContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
  uiContext,
} from "../../../../data/context";
import type { EntityStatesHub } from "../../../../state/entity-states-hub";
import type { EnergyResourceType, EnergyData } from "../../../../data/energy";
import {
  computeEnergyStatisticArea,
  validateEnergyCollectionKey,
} from "../../../../data/energy";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import { isExternalStatistic } from "../../../../data/recorder";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { FrontendLocaleData } from "../../../../data/translation";
import type {
  HomeAssistant,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
  HomeAssistantUI,
} from "../../../../types";
import type { LovelaceCard } from "../../types";
import type {
  EnergyCardDevicesDetailGraphConfig,
  GasDevicesDetailGraphCardConfig,
  HeatDevicesDetailGraphCardConfig,
  WaterDevicesDetailGraphCardConfig,
} from "../types";
import { getCommonOptions } from "./common/energy-chart-options";
import type { HaECOption } from "../../../../resources/echarts/echarts";
import { formatNumber } from "../../../../common/number/format_number";
import type { CustomLegendOption } from "../../../../components/chart/ha-chart-base";
import {
  generateEnergyDevicesDetailGraphData,
  getStatIdFromId,
  limitTooltipParams,
  UNIT,
} from "./energy-devices-detail-graph-data";
import {
  loadResourceSetting,
  saveResourceSetting,
} from "./common/resource-storage";

const TOOLTIP_MAX_ROWS = 10;

const HIDDEN_STATS_SETTING = "devices-hidden-stats";

@customElement("hui-energy-devices-detail-graph-card")
export class HuiEnergyDevicesDetailGraphCard
  extends LitElement
  implements LovelaceCard
{
  public static async getConfigElement() {
    await import("../../editor/config-elements/hui-energy-devices-card-editor");
    return document.createElement("hui-energy-devices-card-editor");
  }

  /** The resource of the legacy card types, which have none in their config */
  protected readonly defaultResource: EnergyResourceType = "electricity";

  @state() private _config?: EnergyCardDevicesDetailGraphConfig;

  @state() private _resource: EnergyResourceType = "electricity";

  public static getStubConfig(
    _hass: HomeAssistant,
    _entities: string[],
    _entitiesFill: string[]
  ): EnergyCardDevicesDetailGraphConfig {
    return {
      type: "energy-devices-detail-graph",
    };
  }

  @state() private _chartData: BarSeriesOption[] = [];

  @state() private _unit = UNIT;

  @state() private _yAxisFractionDigits = 1;

  @state() private _data?: EnergyData;

  // The data the chart was last built from
  private _processedData?: EnergyData;

  @state() private _legendData?: CustomLegendOption["data"];

  @state() private _start = startOfToday();

  @state() private _end = endOfToday();

  @state() private _compareStart?: Date;

  @state() private _compareEnd?: Date;

  @state() private _hiddenStats: string[] = [];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  // Read on demand for labels, so state changes don't rerender the card
  @consume({ context: entityStatesHubContext, subscribe: true })
  private _hub!: EntityStatesHub;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  @consume({ context: uiContext, subscribe: true })
  private _ui!: HomeAssistantUI;

  private _energy = new EnergyCollectionController(this, {
    config: () => this._config,
    onData: (data) => {
      this._data = data;
    },
  });

  public getCardSize(): Promise<number> | number {
    return 3;
  }

  public setConfig(config: EnergyCardDevicesDetailGraphConfig): void {
    if (config.collection_key) {
      validateEnergyCollectionKey(config.collection_key);
    }
    const resource = config.resource ?? this.defaultResource;
    if (resource !== this._resource || !this._config) {
      this._resource = resource;
      // Separate per resource: the untracked series share their ids
      this._hiddenStats =
        loadResourceSetting<string[]>(resource, HIDDEN_STATS_SETTING) ?? [];
    }
    this._config = config;
  }

  private _setHiddenStats(hiddenStats: string[]) {
    this._hiddenStats = hiddenStats;
    saveResourceSetting(this._resource, HIDDEN_STATS_SETTING, hiddenStats);
  }

  protected willUpdate(changedProps: PropertyValues) {
    // Until the data comes, the legend lists the configured devices so the
    // skeleton has as many legend rows as the chart will
    const energyData = this._data ?? this._energy.placeholderData;

    if (
      changedProps.has("_config") ||
      changedProps.has("_i18n") ||
      energyData !== this._processedData
    ) {
      this._processedData = energyData;
      this._processStatistics(energyData);
    }
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    return html`
      <ha-card>
        ${
          this._config.title
            ? html`<h1 class="card-header">${this._config.title}</h1>`
            : ""
        }
        <div
          class="content ${classMap({
            "has-header": !!this._config.title,
          })}"
        >
          ${keyed(
            this._resource,
            html`<ha-chart-base
              .data=${this._chartData}
              .options=${this._createOptions(
                this._start,
                this._end,
                this._i18n.locale,
                this._hassConfig,
                this._unit,
                this._compareStart,
                this._compareEnd,
                this._yAxisFractionDigits,
                this._legendData
              )}
              .expandLegend=${this._config.expand_legend}
              ?loading=${!this._data}
              click-label-for-more-info
              @dataset-hidden=${this._datasetHidden}
              @dataset-unhidden=${this._datasetUnhidden}
              @legend-label-click=${this._handleLegendLabelClick}
            ></ha-chart-base>`
          )}
        </div>
      </ha-card>
    `;
  }

  private _formatOtherDevices = (count: number) =>
    this._i18n.localize(
      "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.other_devices",
      { count }
    );

  private _formatTotal = (total: number) =>
    this._i18n.localize(
      "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.total_consumed",
      { num: formatNumber(total, this._i18n.locale), unit: this._unit }
    );

  // ha-chart-base will track hidden per ID (so it will have two entries for ID and compare-ID)
  // But it will only fire the event for the primary ID, and we will convert and store a list of statistic ids only
  private _datasetHidden(ev) {
    const statId = this._getStatIdFromId(ev.detail.id);
    const hiddenStats =
      loadResourceSetting<string[]>(this._resource, HIDDEN_STATS_SETTING) ?? [];
    this._setHiddenStats(
      hiddenStats.includes(statId) ? hiddenStats : [...hiddenStats, statId]
    );
  }

  private _datasetUnhidden(ev) {
    const statId = this._getStatIdFromId(ev.detail.id);
    const hiddenStats =
      loadResourceSetting<string[]>(this._resource, HIDDEN_STATS_SETTING) ?? [];
    this._setHiddenStats(hiddenStats.filter((stat) => stat !== statId));
  }

  private _handleLegendLabelClick(
    ev: HASSDomEvent<HASSDomEvents["legend-label-click"]>
  ) {
    const entityId = this._getStatIdFromId(ev.detail.id);
    if (isExternalStatistic(entityId)) {
      return;
    }
    if (this._hub.get(entityId)) {
      fireEvent(this, "hass-more-info", { entityId });
    }
  }

  private _createOptions = memoizeOne(
    (
      start: Date,
      end: Date,
      locale: FrontendLocaleData,
      config: HassConfig,
      unit: string | undefined,
      compareStart: Date | undefined,
      compareEnd: Date | undefined,
      yAxisFractionDigits: number,
      legendData: CustomLegendOption["data"]
    ): HaECOption => {
      const commonOptions = getCommonOptions(
        start,
        end,
        locale,
        config,
        unit,
        compareStart,
        compareEnd,
        this._formatTotal,
        false,
        yAxisFractionDigits,
        this._getSeriesArea
      );
      const tooltip = commonOptions.tooltip;
      const baseFormatter =
        tooltip &&
        !Array.isArray(tooltip) &&
        typeof tooltip.formatter === "function"
          ? tooltip.formatter
          : undefined;

      const selected = legendData
        ? legendData
            .filter(
              (d) =>
                d.id && this._hiddenStats.includes(this._getStatIdFromId(d.id))
            )
            .reduce((acc, d) => {
              acc[d.id!] = false;
              return acc;
            }, {})
        : {};

      return {
        ...commonOptions,
        tooltip: {
          ...tooltip,
          formatter: (params: TopLevelFormatterParams) =>
            baseFormatter?.(
              Array.isArray(params)
                ? limitTooltipParams(
                    params,
                    TOOLTIP_MAX_ROWS,
                    this._formatOtherDevices
                  )
                : params
            ) ?? nothing,
        },
        legend: {
          show: true,
          type: "custom",
          data: legendData,
          selected,
        },
        grid: {
          top: 15,
          bottom: 0,
          left: 1,
          right: 1,
          containLabel: true,
        },
      };
    }
  );

  private _processStatistics(energyData?: EnergyData) {
    if (!energyData) {
      return;
    }

    const {
      chartData,
      yAxisFractionDigits,
      legendData,
      unit,
      start,
      end,
      compareStart,
      compareEnd,
    } = generateEnergyDevicesDetailGraphData({
      resource: this._resource,
      localize: this._i18n.localize,
      locale: this._i18n.locale,
      states: this._hub.states,
      formatEntityName: this._formatters.formatEntityName,
      darkMode: this._ui.themes.darkMode,
      energyData,
      config: this._config!,
      computedStyles: getComputedStyle(this),
      now: endOfToday(),
      untrackedOrder: Date.now(),
    });

    this._start = start;
    this._end = end;
    this._compareStart = compareStart;
    this._compareEnd = compareEnd;
    this._legendData = legendData;
    this._unit = unit;
    this._yAxisFractionDigits = yAxisFractionDigits;
    this._chartData = chartData;
  }

  private _getStatIdFromId(id: string): string {
    return getStatIdFromId(id);
  }

  private _getSeriesArea = (seriesId: string): string | undefined =>
    computeEnergyStatisticArea(this._registries, getStatIdFromId(seriesId));

  static styles = css`
    .card-header {
      padding-bottom: 0;
    }
    .content {
      padding: 16px;
    }
    .has-header {
      padding-top: 0;
    }
  `;
}

@customElement("hui-water-devices-detail-graph-card")
class HuiWaterDevicesDetailGraphCard extends HuiEnergyDevicesDetailGraphCard {
  protected readonly defaultResource = "water";

  public static getStubConfig(): WaterDevicesDetailGraphCardConfig {
    return { type: "water-devices-detail-graph" };
  }
}

@customElement("hui-gas-devices-detail-graph-card")
class HuiGasDevicesDetailGraphCard extends HuiEnergyDevicesDetailGraphCard {
  protected readonly defaultResource = "gas";

  public static getStubConfig(): GasDevicesDetailGraphCardConfig {
    return { type: "gas-devices-detail-graph" };
  }
}

@customElement("hui-heat-devices-detail-graph-card")
class HuiHeatDevicesDetailGraphCard extends HuiEnergyDevicesDetailGraphCard {
  protected readonly defaultResource = "heat";

  public static getStubConfig(): HeatDevicesDetailGraphCardConfig {
    return { type: "heat-devices-detail-graph" };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-energy-devices-detail-graph-card": HuiEnergyDevicesDetailGraphCard;
    "hui-water-devices-detail-graph-card": HuiWaterDevicesDetailGraphCard;
    "hui-gas-devices-detail-graph-card": HuiGasDevicesDetailGraphCard;
    "hui-heat-devices-detail-graph-card": HuiHeatDevicesDetailGraphCard;
  }
}
