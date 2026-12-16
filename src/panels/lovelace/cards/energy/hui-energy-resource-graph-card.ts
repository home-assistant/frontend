import { endOfToday, isToday, startOfToday } from "date-fns";
import type { HassConfig, HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import type { BarSeriesOption } from "echarts/charts";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import {
  formatNumber,
  formatNumberWithUnit,
} from "../../../../common/number/format_number";
import type { LocalizeKeys } from "../../../../common/translations/localize";
import { preserveUnchangedRecord } from "../../../../common/util/preserve-unchanged-record";
import "../../../../components/chart/ha-chart-base";
import "../../../../components/ha-card";
import {
  configContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../../../data/context";
import type { EnergyData, MeteredResourceType } from "../../../../data/energy";
import { validateEnergyCollectionKey } from "../../../../data/energy";
import { getResourceSources } from "../../../../data/energy-resources";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import type { FrontendLocaleData } from "../../../../data/translation";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../../types";
import type { LovelaceCard } from "../../types";
import type {
  EnergyGasGraphCardConfig,
  EnergyHeatGraphCardConfig,
  EnergyWaterGraphCardConfig,
  ResourceGraphCardConfig,
} from "../types";
import {
  getStatsDisplayPrecision,
  precisionFormatOptions,
} from "./common/display-precision";
import { getCommonOptions } from "./common/energy-chart-options";
import type { HaECOption } from "../../../../resources/echarts/echarts";
import { generateEnergyResourceGraphData } from "./energy-resource-graph-data";
import "./common/hui-energy-graph-chip";
import "../../../../components/ha-tooltip";

@customElement("hui-energy-resource-graph-card")
export class HuiEnergyResourceGraphCard
  extends LitElement
  implements LovelaceCard
{
  public static async getConfigElement() {
    await import("../../editor/config-elements/hui-energy-graph-card-editor");
    return document.createElement("hui-energy-graph-card-editor");
  }

  /** The resource of the legacy card types, which have none in their config */
  protected readonly defaultResource?: MeteredResourceType;

  @state() private _config?: ResourceGraphCardConfig;

  @state() private _resource!: MeteredResourceType;

  public static getStubConfig(
    _hass: HomeAssistant,
    _entities: string[],
    _entitiesFill: string[]
  ): ResourceGraphCardConfig {
    return {
      type: "energy-resource-graph",
      resource: "gas",
    };
  }

  @state() private _chartData: BarSeriesOption[] = [];

  @state() private _yAxisFractionDigits = 1;

  @state() private _start = startOfToday();

  @state() private _end = endOfToday();

  @state() private _compareStart?: Date;

  @state() private _compareEnd?: Date;

  @state() private _unit?: string;

  @state() private _total?: number;

  @state() private _totalCost?: number;

  @state() private _statIds?: string[];

  private _data?: EnergyData;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, Record<string, string>>({
    transformer: function (this: HuiEnergyResourceGraphCard, states) {
      const units: Record<string, string> = {};
      this._statIds?.forEach((statId) => {
        const unit = states[statId]?.attributes.unit_of_measurement;
        if (unit !== undefined) {
          units[statId] = unit;
        }
      });
      return preserveUnchangedRecord(this._units, units, (a, b) => a === b);
    },
    watch: ["_statIds"],
  })
  private _units?: Record<string, string>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  @transform<HomeAssistant["entities"], Record<string, number>>({
    transformer: function (this: HuiEnergyResourceGraphCard, entities) {
      const precisions: Record<string, number> = {};
      this._statIds?.forEach((statId) => {
        const precision = entities[statId]?.display_precision;
        if (precision !== undefined) {
          precisions[statId] = precision;
        }
      });
      return preserveUnchangedRecord(
        this._precisions,
        precisions,
        (a, b) => a === b
      );
    },
    watch: ["_statIds"],
  })
  private _precisions?: Record<string, number>;

  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntityStates;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @consume({ context: uiContext, subscribe: true })
  private _ui!: HomeAssistantUI;

  constructor() {
    super();
    new EnergyCollectionController(this, {
      config: () => this._config,
      onData: (data) => {
        this._data = data;
        this._getStatistics(data);
      },
    });
  }

  public getCardSize(): Promise<number> | number {
    return 3;
  }

  public setConfig(config: ResourceGraphCardConfig): void {
    const resource =
      ("resource" in config ? config.resource : undefined) ??
      this.defaultResource;
    if (!resource) {
      throw new Error("Missing resource");
    }
    if (config.collection_key) {
      validateEnergyCollectionKey(config.collection_key);
    }
    this._resource = resource;
    this._config = config;
  }

  protected willUpdate(changedProps: PropertyValues) {
    if (
      this._data &&
      (changedProps.has("_config") ||
        changedProps.has("_units") ||
        changedProps.has("_precisions"))
    ) {
      this._getStatistics(this._data);
    }
  }

  private get _displayPrecision(): number | undefined {
    return getStatsDisplayPrecision(
      this._statIds ?? [],
      this._unit,
      this._units,
      this._precisions
    );
  }

  private get _formatOptions(): Intl.NumberFormatOptions | undefined {
    return precisionFormatOptions(this._displayPrecision);
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const formattedTotal = this._total
      ? formatNumberWithUnit(
          this._total,
          this._unit,
          this._i18n.locale,
          this._formatOptions
        )
      : undefined;

    const totalCost =
      this._totalCost !== undefined && this._hassConfig.currency
        ? formatNumber(this._totalCost, this._i18n.locale, {
            style: "currency",
            currency: this._hassConfig.currency,
          })
        : undefined;

    return html`
      <ha-card>
        ${
          this._config.title
            ? html` <div class="card-header">
                <span>${this._config.title}</span>
                <div class="chips">
                  ${
                    this._total
                      ? html`<hui-energy-graph-chip
                          .tooltip=${this._formatTotal(this._total)}
                        >
                          ${formattedTotal}
                        </hui-energy-graph-chip>`
                      : nothing
                  }
                  ${
                    totalCost
                      ? html`<hui-energy-graph-chip
                          .tooltip=${this._i18n.localize(
                            "ui.panel.lovelace.cards.energy.energy_resource_graph.total_cost",
                            { cost: totalCost }
                          )}
                        >
                          ${totalCost}
                        </hui-energy-graph-chip>`
                      : nothing
                  }
                </div>
              </div>`
            : nothing
        }
        <div
          class="content ${classMap({
            "has-header": !!this._config.title,
          })}"
        >
          <ha-chart-base
            .data=${this._chartData}
            .options=${this._createOptions(
              this._start,
              this._end,
              this._i18n.locale,
              this._hassConfig,
              this._unit,
              this._compareStart,
              this._compareEnd,
              this._displayPrecision ?? this._yAxisFractionDigits
            )}
            chart-type="bar"
            ?loading=${!this._data}
          ></ha-chart-base>
          ${
            this._data && !this._chartData.length
              ? html`<div class="no-data">
                  ${
                    isToday(this._start)
                      ? this._i18n.localize(
                          "ui.panel.lovelace.cards.energy.no_data"
                        )
                      : this._i18n.localize(
                          "ui.panel.lovelace.cards.energy.no_data_period"
                        )
                  }
                </div>`
              : ""
          }
        </div>
      </ha-card>
    `;
  }

  private _formatTotal = (total: number) =>
    this._i18n.localize(
      "ui.panel.lovelace.cards.energy.energy_resource_graph.total_consumed",
      {
        num: formatNumber(total, this._i18n.locale, this._formatOptions),
        unit: this._unit,
      }
    );

  private _createOptions = memoizeOne(
    (
      start: Date,
      end: Date,
      locale: FrontendLocaleData,
      config: HassConfig,
      unit: string | undefined,
      compareStart: Date | undefined,
      compareEnd: Date | undefined,
      yAxisFractionDigits: number
    ): HaECOption =>
      getCommonOptions(
        start,
        end,
        locale,
        config,
        unit,
        compareStart,
        compareEnd,
        this._formatTotal,
        false,
        yAxisFractionDigits
      )
  );

  private _getStatistics(energyData: EnergyData): void {
    const resource = this._resource;
    const statIds = getResourceSources(energyData.prefs, resource).map(
      (source) => source.stat_energy_from
    );
    if (
      !this._statIds ||
      statIds.length !== this._statIds.length ||
      statIds.some((statId, idx) => statId !== this._statIds![idx])
    ) {
      this._statIds = statIds;
    }

    const result = generateEnergyResourceGraphData({
      resource,
      states: this._states,
      formatEntityName: this._formatters.formatEntityName,
      darkMode: this._ui.themes.darkMode,
      energyData,
      computedStyles: getComputedStyle(this),
      now: endOfToday(),
      combinedName:
        (this._config!.combine_sources ?? energyData.combineSources)
          ? this._i18n.localize(
              `ui.panel.lovelace.cards.energy.energy_distribution.${resource}` as LocalizeKeys
            )
          : undefined,
      entityUnits: this._units,
      displayPrecisions: this._precisions,
    });

    this._start = result.start;
    this._end = result.end;
    this._compareStart = result.compareStart;
    this._compareEnd = result.compareEnd;
    this._unit = result.unit;
    this._yAxisFractionDigits = result.yAxisFractionDigits;
    this._chartData = result.chartData;
    this._total = result.total;
    this._totalCost = result.totalCost;
  }

  static styles = css`
    ha-card {
      height: 100%;
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 0;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--ha-space-2);
    }
    .content {
      padding: var(--ha-space-4);
    }
    .has-header {
      padding-top: 0;
    }
    .no-data {
      position: absolute;
      height: 100%;
      top: 0;
      inset-inline: 0;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 20%;
      margin-inline-start: var(--ha-space-8);
      box-sizing: border-box;
    }
  `;
}

@customElement("hui-energy-gas-graph-card")
class HuiEnergyGasGraphCard extends HuiEnergyResourceGraphCard {
  protected readonly defaultResource = "gas";

  public static getStubConfig(): EnergyGasGraphCardConfig {
    return { type: "energy-gas-graph" };
  }
}

@customElement("hui-energy-water-graph-card")
class HuiEnergyWaterGraphCard extends HuiEnergyResourceGraphCard {
  protected readonly defaultResource = "water";

  public static getStubConfig(): EnergyWaterGraphCardConfig {
    return { type: "energy-water-graph" };
  }
}

@customElement("hui-energy-heat-graph-card")
class HuiEnergyHeatGraphCard extends HuiEnergyResourceGraphCard {
  protected readonly defaultResource = "heat";

  public static getStubConfig(): EnergyHeatGraphCardConfig {
    return { type: "energy-heat-graph" };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-energy-resource-graph-card": HuiEnergyResourceGraphCard;
    "hui-energy-gas-graph-card": HuiEnergyGasGraphCard;
    "hui-energy-water-graph-card": HuiEnergyWaterGraphCard;
    "hui-energy-heat-graph-card": HuiEnergyHeatGraphCard;
  }
}
