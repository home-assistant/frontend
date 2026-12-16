import type { HassConfig, HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import {
  formatNumber,
  formatNumberWithUnit,
} from "../../../../common/number/format_number";
import { shallowEqual } from "../../../../common/util/shallow-equal";
import { getEnergyColor } from "./common/color";
import "../../../../components/ha-card";
import {
  configContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../../../data/context";
import type {
  EnergyData,
  EnergySourceByType,
  MeteredResourceType,
} from "../../../../data/energy";
import {
  calculateGridNetCost,
  energySourcesByType,
  fixedCostsByResource,
  getBatteryEnergyStatIds,
  getBatteryName,
  validateEnergyCollectionKey,
} from "../../../../data/energy";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import {
  calculateStatisticSumGrowth,
  getStatisticLabel,
  isExternalStatistic,
} from "../../../../data/recorder";
import type { Themes } from "../../../../data/ws-themes";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../../types";
import type { LovelaceCard } from "../../types";
import type { EnergySourcesTableCardConfig } from "../types";
import { fireEvent } from "../../../../common/dom/fire_event";

const colorPropertyMap = {
  grid_return: "--energy-grid-return-color",
  grid_consumption: "--energy-grid-consumption-color",
  battery_in: "--energy-battery-in-color",
  battery_out: "--energy-battery-out-color",
  solar: "--energy-solar-color",
  gas: "--energy-gas-color",
  heat: "--energy-heat-color",
  water: "--energy-water-color",
  home: "--primary-color",
};

@customElement("hui-energy-sources-table-card")
export class HuiEnergySourcesTableCard
  extends LitElement
  implements LovelaceCard
{
  public static async getConfigElement() {
    await import("../../editor/config-elements/hui-energy-sources-table-card-editor");
    return document.createElement("hui-energy-sources-table-card-editor");
  }

  @state() private _config?: EnergySourcesTableCardConfig;

  public static getStubConfig(
    _hass: HomeAssistant,
    _entities: string[],
    _entitiesFill: string[]
  ): EnergySourcesTableCardConfig {
    return {
      type: "energy-sources-table",
      show_only_totals: false,
      types: ["grid", "solar", "battery", "home"],
    };
  }

  @state() private _data?: EnergyData;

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
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, Themes>({
    transformer: ({ themes }) => themes,
  })
  private _themes!: Themes;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  // Not @state: energy sensors update constantly and labels only need names.
  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntityStates;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, Record<string, string | undefined>>({
    transformer: function (this: HuiEnergySourcesTableCard, states) {
      const next: Record<string, string | undefined> = {};
      if (this._data) {
        for (const source of energySourcesByType(this._data.prefs).gas ?? []) {
          next[source.stat_energy_from] =
            states?.[source.stat_energy_from]?.attributes.unit_of_measurement;
        }
      }
      return shallowEqual(this._gasUnits, next) ? this._gasUnits : next;
    },
    watch: ["_data"],
  })
  private _gasUnits?: Record<string, string | undefined>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  @transform<HomeAssistant["entities"], Record<string, number | undefined>>({
    transformer: function (this: HuiEnergySourcesTableCard, entities) {
      const next: Record<string, number | undefined> = {};
      if (this._data) {
        for (const source of energySourcesByType(this._data.prefs).gas ?? []) {
          next[source.stat_energy_from] =
            entities?.[source.stat_energy_from]?.display_precision;
        }
      }
      return shallowEqual(this._gasDisplayPrecisions, next)
        ? this._gasDisplayPrecisions
        : next;
    },
    watch: ["_data"],
  })
  private _gasDisplayPrecisions?: Record<string, number | undefined>;

  private _energy = new EnergyCollectionController(this, {
    config: () => this._config,
    onData: (data) => {
      this._data = data;
    },
  });

  public getCardSize(): Promise<number> | number {
    return 3;
  }

  public setConfig(config: EnergySourcesTableCardConfig): void {
    if (config.collection_key) {
      validateEnergyCollectionKey(config.collection_key);
    }
    this._config = config;
  }

  protected _renderRow(
    computedStyles: CSSStyleDeclaration,
    type: string,
    statId: string,
    idx: number,
    energy: number | null,
    compareEnergy: number | null,
    energyUnit: string,
    cost: number | null,
    compareCost: number | null,
    showCosts: boolean,
    compare: boolean,
    name?: string,
    moreInfo = true
  ) {
    const displayPrecision =
      type === "gas" && this._gasUnits?.[statId] === energyUnit
        ? this._gasDisplayPrecisions?.[statId]
        : undefined;

    const formatOptions =
      displayPrecision !== undefined
        ? {
            minimumFractionDigits: displayPrecision,
            maximumFractionDigits: displayPrecision,
          }
        : undefined;

    const formattedEnergy =
      energy === null
        ? ""
        : formatNumberWithUnit(
            energy,
            energyUnit,
            this._i18n.locale,
            formatOptions
          );
    const formattedCompareEnergy =
      compareEnergy === null
        ? ""
        : formatNumberWithUnit(
            compareEnergy,
            energyUnit,
            this._i18n.locale,
            formatOptions
          );

    const label =
      name ||
      getStatisticLabel(
        this._states,
        this._formatEntityName,
        statId,
        this._data?.statsMetadata[statId]
      );

    return html`<tr
      class="mdc-data-table__row ${classMap({
        clickable: moreInfo && !isExternalStatistic(statId),
      })}"
      @click=${this._handleMoreInfo}
      .entity=${moreInfo ? statId : undefined}
    >
      <td class="mdc-data-table__cell cell-bullet">
        <div
          class="bullet"
          style=${styleMap({
            borderColor: getEnergyColor(
              computedStyles,
              this._themes.darkMode,
              false,
              false,
              colorPropertyMap[type],
              idx
            ),
            backgroundColor: getEnergyColor(
              computedStyles,
              this._themes.darkMode,
              true,
              false,
              colorPropertyMap[type],
              idx
            ),
          })}
        ></div>
      </td>
      <th class="mdc-data-table__cell cell-source" scope="row" .title=${label}>
        ${label}
      </th>
      ${this._renderValueCell(
        formattedEnergy,
        compare ? formattedCompareEnergy : undefined
      )}
      ${
        showCosts
          ? this._renderValueCell(
              this._formatCost(cost),
              compare ? this._formatCost(compareCost) : undefined
            )
          : ""
      }
    </tr>`;
  }

  protected _renderTotalRow(
    label: string,
    energy: number | null,
    compareEnergy: number | null,
    energyUnit: string,
    cost: number | null,
    compareCost: number | null,
    showCosts: boolean,
    compare: boolean,
    bulletColor?: { border: string; background: string },
    isFinalTotal?: boolean,
    formatOptions?: Intl.NumberFormatOptions
  ) {
    const formattedEnergy =
      energy === null
        ? ""
        : formatNumberWithUnit(
            energy,
            energyUnit,
            this._i18n.locale,
            formatOptions
          );
    const formattedCompareEnergy =
      compareEnergy === null
        ? ""
        : formatNumberWithUnit(
            compareEnergy,
            energyUnit,
            this._i18n.locale,
            formatOptions
          );

    return html` <tr
      class="mdc-data-table__row ${bulletColor && !isFinalTotal ? "" : "total"}"
    >
      <td class="mdc-data-table__cell cell-bullet">
        ${
          bulletColor
            ? html`<div
                class="bullet"
                style=${styleMap({
                  borderColor: bulletColor.border,
                  backgroundColor: bulletColor.background,
                })}
              ></div>`
            : nothing
        }
      </td>
      <th class="mdc-data-table__cell cell-source" scope="row" .title=${label}>
        ${label}
      </th>
      ${this._renderValueCell(
        formattedEnergy,
        compare ? formattedCompareEnergy : undefined
      )}
      ${
        showCosts
          ? this._renderValueCell(
              this._formatCost(cost),
              compare ? this._formatCost(compareCost) : undefined
            )
          : ""
      }
    </tr>`;
  }

  private _formatCost(cost: number | null): string {
    return cost !== null
      ? formatNumber(cost, this._i18n.locale, {
          style: "currency",
          currency: this._hassConfig.currency!,
        })
      : "";
  }

  private _renderValueCell(value: string, compareValue: string | undefined) {
    return html`<td class="mdc-data-table__cell mdc-data-table__cell--numeric">
      <div>${value}</div>
      ${compareValue ? html`<div class="compare">${compareValue}</div>` : nothing}
    </td>`;
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    // Until the data comes, the table has a row for every configured source,
    // so the skeleton has as many rows as the table will
    const data = this._data ?? this._energy.placeholderData;
    const placeholder = !this._data;

    if (!data) {
      return html`<ha-card>
        ${
          this._config.title
            ? html`<h1 class="card-header">${this._config.title}</h1>`
            : ""
        }
        <div class="loading" data-skeleton="block">
          ${this._i18n.localize("ui.panel.lovelace.cards.energy.loading")}
        </div>
      </ha-card>`;
    }

    let totalGrid = 0;
    let gridImportIdx = 0;
    let gridExportIdx = 0;
    let totalBattery = 0;

    let totalGridCompare = 0;
    let totalBatteryCompare = 0;

    const totals = {
      gas: 0,
      heat: 0,
      water: 0,
      solar: 0,
    };
    const totalsCompare = {
      gas: 0,
      heat: 0,
      water: 0,
      solar: 0,
    };
    const totalCosts = {
      gas: 0,
      heat: 0,
      water: 0,
    };
    const totalCostsCompare = {
      gas: 0,
      heat: 0,
      water: 0,
    };
    const hasCosts = {
      gas: false,
      heat: false,
      water: false,
    };

    const allTypes = energySourcesByType(data.prefs);
    const pickedTypes = this._config?.types;
    const types = pickedTypes
      ? Object.fromEntries(
          Object.entries(allTypes).filter(([key]) =>
            pickedTypes.includes(key as keyof EnergySourceByType)
          )
        )
      : allTypes;

    const computedStyles = getComputedStyle(this);

    const typeBulletColor = (type: keyof typeof colorPropertyMap) => ({
      border: getEnergyColor(
        computedStyles,
        this._themes.darkMode,
        false,
        false,
        colorPropertyMap[type],
        0
      ),
      background: getEnergyColor(
        computedStyles,
        this._themes.darkMode,
        true,
        false,
        colorPropertyMap[type],
        0
      ),
    });

    // Check if any source has cost configuration
    const gridHasCosts = types.grid?.some(
      (source) =>
        source.stat_cost ||
        source.entity_energy_price ||
        source.number_energy_price ||
        source.stat_compensation ||
        source.entity_energy_price_export ||
        source.number_energy_price_export
    );

    const showCosts = !!(
      gridHasCosts ||
      types.gas?.some(
        (flow) =>
          flow.stat_cost || flow.entity_energy_price || flow.number_energy_price
      ) ||
      types.heat?.some(
        (flow) =>
          flow.stat_cost ||
          flow.entity_energy_price ||
          flow.number_energy_price != null
      ) ||
      types.water?.some(
        (flow) =>
          flow.stat_cost || flow.entity_energy_price || flow.number_energy_price
      ) ||
      data.prefs.fixed_costs.some(
        (fixedCost) =>
          types[
            fixedCost.resource === "electricity" ? "grid" : fixedCost.resource
          ]
      )
    );

    const units = {
      solar: "kWh",
      heat: data.units.heat,
      gas: data.units.gas,
      water: data.units.water,
    };

    const gasDisplayPrecisions = types.gas
      ?.filter(
        (source) => this._gasUnits?.[source.stat_energy_from] === units.gas
      )
      .map((source) => this._gasDisplayPrecisions?.[source.stat_energy_from])
      .filter((precision): precision is number => precision !== undefined);

    const gasDisplayPrecision = gasDisplayPrecisions?.length
      ? Math.max(...gasDisplayPrecisions)
      : undefined;

    const gasFormatOptions =
      gasDisplayPrecision !== undefined
        ? {
            minimumFractionDigits: gasDisplayPrecision,
            maximumFractionDigits: gasDisplayPrecision,
          }
        : undefined;

    // Before the data, the collection's comparison says whether the previous
    // period shows, so the skeleton has its second lines
    const compare = placeholder
      ? !!this._energy.collection?.compare
      : data.statsCompare !== undefined;

    const gridCost = types.grid
      ? calculateGridNetCost(types.grid, data.info, data.stats)
      : undefined;
    const gridCostCompare =
      data.statsCompare && types.grid
        ? calculateGridNetCost(types.grid, data.info, data.statsCompare)
        : undefined;
    const gridHasEnergy = !!types.grid?.some(
      (source) => !!source.stat_energy_from || !!source.stat_energy_to
    );

    // Before the data, the grid has a cost if it's set up with one, like gas
    // and water, so the skeleton has the same total rows as the table. Fixed
    // costs are added to these while their rows render.
    let hasGridCost =
      gridCost !== undefined ||
      gridCostCompare !== undefined ||
      (placeholder && !!gridHasCosts);
    let totalGridCost = gridCost ?? 0;
    let totalGridCostCompare = gridCostCompare ?? 0;

    const _extractStatData = (
      statId: string,
      costStatId: string | null
    ): {
      hasData: boolean;
      energy: number;
      energyCompare: number;
      cost: number;
      costCompare: number;
    } => {
      const energy = calculateStatisticSumGrowth(data.stats[statId]);

      const compareEnergy =
        compare && calculateStatisticSumGrowth(data.statsCompare?.[statId]);

      const cost =
        (costStatId && calculateStatisticSumGrowth(data.stats[costStatId])) ||
        0;

      const costCompare =
        (compare &&
          costStatId &&
          calculateStatisticSumGrowth(data.statsCompare?.[costStatId])) ||
        0;

      // Before the data, a source shows unless its sensor is gone, as the
      // table leaves out sources without data
      const noData = placeholder
        ? !isExternalStatistic(statId) && !this._states[statId]
        : energy === null && (!compare || compareEnergy === null);

      if (noData) {
        return {
          hasData: false,
          energy: energy || 0,
          energyCompare: compareEnergy || 0,
          cost,
          costCompare,
        };
      }

      return {
        hasData: true,
        energy: energy || 0,
        energyCompare: compareEnergy || 0,
        cost,
        costCompare,
      };
    };

    const _sumStatData = (statIds: string[]) =>
      statIds.reduce(
        (sum, statId) => {
          const statData = _extractStatData(statId, null);
          return {
            hasData: sum.hasData || statData.hasData,
            energy: sum.energy + statData.energy,
            energyCompare: sum.energyCompare + statData.energyCompare,
          };
        },
        { hasData: false, energy: 0, energyCompare: 0 }
      );

    const showOnlyTotals = this._config.show_only_totals;
    const combine =
      !showOnlyTotals &&
      (this._config.combine_sources ?? data.combineSources ?? false);
    const combineType = (type: keyof EnergySourceByType) =>
      combine && (types[type]?.length ?? 0) > 1;

    const combinedRows: Partial<
      Record<
        keyof typeof colorPropertyMap,
        {
          energy: number;
          energyCompare: number;
          cost: number | null;
          costCompare: number | null;
        }
      >
    > = {};

    const addToCombinedRow = (
      type: keyof typeof colorPropertyMap,
      energy: number,
      energyCompare: number,
      cost: number | null = null,
      costCompare: number | null = null
    ) => {
      const row = combinedRows[type];
      if (!row) {
        combinedRows[type] = { energy, energyCompare, cost, costCompare };
        return;
      }
      row.energy += energy;
      row.energyCompare += energyCompare;
      if (cost !== null) {
        row.cost = (row.cost ?? 0) + cost;
      }
      if (costCompare !== null) {
        row.costCompare = (row.costCompare ?? 0) + costCompare;
      }
    };

    const renderCombinedRow = (
      type: keyof typeof colorPropertyMap,
      label: string
    ) => {
      const row = combinedRows[type];
      return row
        ? this._renderTotalRow(
            label,
            row.energy,
            row.energyCompare,
            "kWh",
            row.cost,
            row.costCompare,
            showCosts,
            compare,
            typeBulletColor(type),
            false
          )
        : nothing;
    };

    const batteryName = this._i18n.localize(
      "ui.panel.lovelace.cards.energy.energy_distribution.battery"
    );
    const gridName = this._i18n.localize(
      "ui.panel.lovelace.cards.energy.energy_distribution.grid"
    );

    const fixedCosts = fixedCostsByResource(data.prefs);

    const _renderFixedCosts = (type: "grid" | MeteredResourceType) => {
      const sourceCount = types[type]?.length;
      if (!sourceCount) {
        return nothing;
      }
      return fixedCosts[type === "grid" ? "electricity" : type]?.map(
        (fixedCost, idx) => {
          // Before the data, every configured fixed cost has a row, as its
          // sensor and statistics aren't known yet
          const statId: string | undefined =
            data.info.fixed_cost_sensors[fixedCost.id];
          if (!statId && !placeholder) {
            return nothing;
          }

          const cost = statId
            ? calculateStatisticSumGrowth(data.stats[statId])
            : 0;
          const costCompare = !compare
            ? null
            : statId
              ? calculateStatisticSumGrowth(data.statsCompare?.[statId])
              : 0;

          if (cost === null && costCompare === null) {
            return nothing;
          }

          if (type === "grid") {
            hasGridCost = true;
            totalGridCost += cost ?? 0;
            totalGridCostCompare += costCompare ?? 0;
          } else {
            hasCosts[type] = true;
            totalCosts[type] += cost ?? 0;
            totalCostsCompare[type] += costCompare ?? 0;
          }

          if (showOnlyTotals) {
            return nothing;
          }

          // Shades after the source rows keep the bullets distinct from them
          return this._renderRow(
            computedStyles,
            type === "grid" ? "grid_consumption" : type,
            statId ?? "",
            sourceCount + idx,
            null,
            null,
            "",
            cost,
            costCompare,
            showCosts,
            compare,
            fixedCost.name,
            !!statId
          );
        }
      );
    };

    const _renderSimpleCategory = (type: "solar" | "gas" | "water" | "heat") =>
      html` ${types[type]?.map((source, idx) => {
        const cost_stat =
          type in hasCosts &&
          (source.stat_cost || data.info.cost_sensors[source.stat_energy_from]);

        // Before the data, a source set up with a price has a cost too, as
        // the cost sensor made from that price isn't known yet
        const hasCost =
          !!cost_stat ||
          (placeholder &&
            source.type !== "solar" &&
            (!!source.entity_energy_price ||
              source.number_energy_price != null));

        const { hasData, energy, energyCompare, cost, costCompare } =
          _extractStatData(source.stat_energy_from, cost_stat || null);

        if (!hasData && !cost && !costCompare) {
          return nothing;
        }

        totals[type] += energy;
        totalsCompare[type] += energyCompare;
        if (hasCost) {
          hasCosts[type] = true;
          totalCosts[type] += cost;
          totalCostsCompare[type] += costCompare;
        }

        if (showOnlyTotals || combineType(type)) {
          return nothing;
        }

        return this._renderRow(
          computedStyles,
          type,
          source.stat_energy_from,
          idx,
          energy,
          energyCompare,
          units[type],
          hasCost ? cost : null,
          hasCost ? costCompare : null,
          showCosts,
          compare,
          source.name
        );
      })}
      ${type !== "solar" ? _renderFixedCosts(type) : nothing}
      ${
        types[type]
          ? this._renderTotalRow(
              this._i18n.localize(
                `ui.panel.lovelace.cards.energy.energy_sources_table.${type}_total`
              ),
              totals[type],
              totalsCompare[type],
              units[type],
              hasCosts[type] ? totalCosts[type] : null,
              hasCosts[type] ? totalCostsCompare[type] : null,
              showCosts,
              compare,
              showOnlyTotals || combineType(type)
                ? typeBulletColor(type)
                : undefined,
              false,
              type === "gas" ? gasFormatOptions : undefined
            )
          : ""
      }`;

    return html` <ha-card>
      ${
        this._config.title
          ? html`<h1 class="card-header">${this._config.title}</h1>`
          : ""
      }
      <div class="mdc-data-table">
        <div class="mdc-data-table__table-container">
          <table class="mdc-data-table__table" aria-label="Energy sources">
            <thead>
              <tr class="mdc-data-table__header-row">
                <th class="mdc-data-table__header-cell cell-bullet"></th>
                <th
                  class="mdc-data-table__header-cell cell-source"
                  role="columnheader"
                  scope="col"
                >
                  ${this._i18n.localize(
                    "ui.panel.lovelace.cards.energy.energy_sources_table.source"
                  )}
                </th>
                <th
                  class="mdc-data-table__header-cell mdc-data-table__header-cell--numeric"
                  role="columnheader"
                  scope="col"
                >
                  ${this._i18n.localize(
                    "ui.panel.lovelace.cards.energy.energy_sources_table.energy"
                  )}
                  ${
                    compare
                      ? html`<div class="compare">
                          ${this._i18n.localize(
                            "ui.panel.lovelace.cards.energy.energy_sources_table.previous_energy"
                          )}
                        </div>`
                      : nothing
                  }
                </th>
                ${
                  showCosts
                    ? html` <th
                        class="mdc-data-table__header-cell mdc-data-table__header-cell--numeric"
                        role="columnheader"
                        scope="col"
                      >
                        ${this._i18n.localize(
                          "ui.panel.lovelace.cards.energy.energy_sources_table.cost"
                        )}
                        ${
                          compare
                            ? html`<div class="compare">
                                ${this._i18n.localize(
                                  "ui.panel.lovelace.cards.energy.energy_sources_table.previous_cost"
                                )}
                              </div>`
                            : nothing
                        }
                      </th>`
                    : ""
                }
              </tr>
            </thead>
            <tbody class="mdc-data-table__content">
              ${types.home?.map((source, idx) => {
                const { hasData, energy, energyCompare } = _extractStatData(
                  source.stat_energy_to,
                  null
                );
                return hasData
                  ? this._renderRow(
                      computedStyles,
                      "home",
                      source.stat_energy_to,
                      idx,
                      energy,
                      energyCompare,
                      "kWh",
                      null,
                      null,
                      showCosts,
                      compare,
                      source.name || this._hassConfig.location_name
                    )
                  : nothing;
              })}
              ${_renderSimpleCategory("solar")}
              ${types.battery?.map((source, idx) => {
                const { charge, discharge } = getBatteryEnergyStatIds(source);
                const {
                  hasData: hasFromData,
                  energy: energyFrom,
                  energyCompare: energyFromCompare,
                } = _sumStatData(discharge);
                const {
                  hasData: hasToData,
                  energy: energyTo,
                  energyCompare: energyToCompare,
                } = _sumStatData(charge);

                if (!hasFromData && !hasToData) {
                  return nothing;
                }

                totalBattery += energyFrom - energyTo;
                totalBatteryCompare += energyFromCompare - energyToCompare;

                if (showOnlyTotals) {
                  return nothing;
                }

                if (combineType("battery")) {
                  addToCombinedRow(
                    "battery_out",
                    energyFrom,
                    energyFromCompare
                  );
                  addToCombinedRow("battery_in", -energyTo, -energyToCompare);
                  return nothing;
                }

                const name = getBatteryName(
                  this._states,
                  this._formatEntityName,
                  source,
                  data.statsMetadata
                );
                return html` ${this._renderRow(
                  computedStyles,
                  "battery_out",
                  discharge[0],
                  idx,
                  energyFrom,
                  energyFromCompare,
                  "kWh",
                  null,
                  null,
                  showCosts,
                  compare,
                  name
                    ? this._i18n.localize(
                        "ui.panel.lovelace.cards.energy.energy_sources_table.named_battery_discharged",
                        { name }
                      )
                    : "",
                  discharge.length === 1
                )}${this._renderRow(
                  computedStyles,
                  "battery_in",
                  charge[0],
                  idx,
                  -energyTo,
                  -energyToCompare,
                  "kWh",
                  null,
                  null,
                  showCosts,
                  compare,
                  name
                    ? this._i18n.localize(
                        "ui.panel.lovelace.cards.energy.energy_sources_table.named_battery_charged",
                        { name }
                      )
                    : "",
                  charge.length === 1
                )}`;
              })}
              ${renderCombinedRow(
                "battery_out",
                this._i18n.localize(
                  "ui.panel.lovelace.cards.energy.energy_sources_table.named_battery_discharged",
                  { name: batteryName }
                )
              )}
              ${renderCombinedRow(
                "battery_in",
                this._i18n.localize(
                  "ui.panel.lovelace.cards.energy.energy_sources_table.named_battery_charged",
                  { name: batteryName }
                )
              )}
              ${
                types.battery
                  ? this._renderTotalRow(
                      this._i18n.localize(
                        "ui.panel.lovelace.cards.energy.energy_sources_table.battery_total"
                      ),
                      totalBattery,
                      totalBatteryCompare,
                      "kWh",
                      null,
                      null,
                      showCosts,
                      compare,
                      showOnlyTotals
                        ? typeBulletColor("battery_out")
                        : undefined
                    )
                  : ""
              }
              ${types.grid?.map((source) => {
                const importResult = (() => {
                  if (!source.stat_energy_from) return nothing;
                  const idx = gridImportIdx++;

                  const cost_stat =
                    source.stat_cost ||
                    data.info.cost_sensors[source.stat_energy_from];
                  const { hasData, energy, energyCompare, cost, costCompare } =
                    _extractStatData(
                      source.stat_energy_from,
                      cost_stat || null
                    );

                  if (!hasData && !cost && !costCompare) {
                    return nothing;
                  }

                  totalGrid += energy;
                  totalGridCompare += energyCompare;

                  if (showOnlyTotals) {
                    return nothing;
                  }

                  if (combineType("grid")) {
                    addToCombinedRow(
                      "grid_consumption",
                      energy,
                      energyCompare,
                      cost,
                      costCompare
                    );
                    return nothing;
                  }

                  const name = !source.name
                    ? ""
                    : source.stat_energy_to
                      ? this._i18n.localize(
                          "ui.panel.lovelace.cards.energy.energy_sources_table.named_grid_imported",
                          { name: source.name }
                        )
                      : source.name;

                  return this._renderRow(
                    computedStyles,
                    "grid_consumption",
                    source.stat_energy_from,
                    idx,
                    energy,
                    energyCompare,
                    "kWh",
                    cost,
                    costCompare,
                    showCosts,
                    compare,
                    name
                  );
                })();

                const exportResult = (() => {
                  if (!source.stat_energy_to) return nothing;
                  const idx = gridExportIdx++;

                  const cost_stat =
                    source.stat_compensation ||
                    data.info.cost_sensors[source.stat_energy_to];
                  const { hasData, energy, energyCompare, cost, costCompare } =
                    _extractStatData(source.stat_energy_to, cost_stat || null);

                  if (!hasData && !cost && !costCompare) {
                    return nothing;
                  }
                  totalGrid -= energy;
                  totalGridCompare -= energyCompare;

                  if (showOnlyTotals) {
                    return nothing;
                  }

                  if (combineType("grid")) {
                    addToCombinedRow(
                      "grid_return",
                      -energy,
                      -energyCompare,
                      -cost,
                      -costCompare
                    );
                    return nothing;
                  }

                  const name = !source.name
                    ? ""
                    : source.stat_energy_from
                      ? this._i18n.localize(
                          "ui.panel.lovelace.cards.energy.energy_sources_table.named_grid_exported",
                          { name: source.name }
                        )
                      : source.name;

                  return this._renderRow(
                    computedStyles,
                    "grid_return",
                    source.stat_energy_to,
                    idx,
                    -energy,
                    -energyCompare,
                    "kWh",
                    -cost,
                    -costCompare,
                    showCosts,
                    compare,
                    name
                  );
                })();

                return html`${importResult}${exportResult}`;
              })}
              ${renderCombinedRow(
                "grid_consumption",
                types.grid?.some((source) => source.stat_energy_to)
                  ? this._i18n.localize(
                      "ui.panel.lovelace.cards.energy.energy_sources_table.named_grid_imported",
                      { name: gridName }
                    )
                  : gridName
              )}
              ${renderCombinedRow(
                "grid_return",
                types.grid?.some((source) => source.stat_energy_from)
                  ? this._i18n.localize(
                      "ui.panel.lovelace.cards.energy.energy_sources_table.named_grid_exported",
                      { name: gridName }
                    )
                  : gridName
              )}
              ${_renderFixedCosts("grid")}
              ${
                types.grid && (gridHasEnergy || hasGridCost)
                  ? this._renderTotalRow(
                      this._i18n.localize(
                        "ui.panel.lovelace.cards.energy.energy_sources_table.grid_total"
                      ),
                      gridHasEnergy ? totalGrid : null,
                      gridHasEnergy ? totalGridCompare : null,
                      "kWh",
                      hasGridCost ? totalGridCost : null,
                      hasGridCost ? totalGridCostCompare : null,
                      showCosts,
                      compare,
                      showOnlyTotals
                        ? typeBulletColor("grid_consumption")
                        : undefined
                    )
                  : ""
              }
              ${_renderSimpleCategory("gas")} ${_renderSimpleCategory("water")}
              ${_renderSimpleCategory("heat")}
              ${
                [
                  hasCosts.gas,
                  hasCosts.water,
                  hasCosts.heat,
                  hasGridCost,
                ].filter(Boolean).length > 1
                  ? this._renderTotalRow(
                      this._i18n.localize(
                        "ui.panel.lovelace.cards.energy.energy_sources_table.total_costs"
                      ),
                      null,
                      null,
                      "",
                      totalCosts.gas +
                        totalGridCost +
                        totalCosts.water +
                        totalCosts.heat,
                      totalCostsCompare.gas +
                        totalGridCostCompare +
                        totalCostsCompare.water +
                        totalCostsCompare.heat,
                      showCosts,
                      compare,
                      undefined,
                      true
                    )
                  : ""
              }
            </tbody>
          </table>
        </div>
      </div>
    </ha-card>`;
  }

  private _handleMoreInfo(ev): void {
    if (window.getSelection()?.toString()) {
      return;
    }
    const entityId = ev.currentTarget?.entity;
    if (entityId && !isExternalStatistic(entityId)) {
      fireEvent(this, "hass-more-info", { entityId });
    }
  }

  static styles: CSSResultGroup = css`
    .mdc-data-table__content,
    .mdc-data-table__cell {
      font-family: var(--ha-font-family-body);
      -moz-osx-font-smoothing: var(--ha-moz-osx-font-smoothing);
      -webkit-font-smoothing: var(--ha-font-smoothing);
      font-size: var(--ha-font-size-m);
      line-height: var(--ha-line-height-normal);
      font-weight: var(--ha-font-weight-normal);
      letter-spacing: 0.0178571429em;
      text-decoration: inherit;
      text-transform: inherit;
    }
    .mdc-data-table {
      background: transparent;
      border-radius: var(--ha-border-radius-sm);
      border: 0;
      box-sizing: border-box;
      display: inline-flex;
      flex-direction: column;
      position: relative;
      width: 100%;
    }
    .mdc-data-table__table-container {
      overflow-x: auto;
      width: 100%;
    }
    .mdc-data-table__table {
      user-select: text;
      width: 100%;
      min-width: 100%;
      border: 0;
      border-spacing: 0;
      white-space: nowrap;
    }
    .mdc-data-table__header-row {
      height: 56px;
    }
    .mdc-data-table__row {
      background-color: inherit;
      height: 52px;
    }
    .mdc-data-table__header-cell,
    .mdc-data-table__cell {
      border-bottom-width: 1px;
      border-bottom-style: solid;
      box-sizing: border-box;
      color: var(--primary-text-color);
      border-bottom-color: var(--divider-color);
      overflow: hidden;
      padding: 0 16px;
      text-align: var(--float-start);
      text-overflow: ellipsis;
    }
    .cell-source {
      min-width: 100px;
      max-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mdc-data-table__header-cell {
      background: transparent;
      font-family: var(--ha-font-family-body);
      -moz-osx-font-smoothing: var(--ha-moz-osx-font-smoothing);
      -webkit-font-smoothing: var(--ha-font-smoothing);
      font-size: var(--ha-font-size-m);
      line-height: var(--ha-line-height-normal);
      font-weight: var(--ha-font-weight-medium);
      letter-spacing: 0.0071428571em;
      text-decoration: inherit;
      text-transform: inherit;
    }
    .mdc-data-table__row:last-child .mdc-data-table__cell {
      border-bottom: none;
    }
    .mdc-data-table__row:not(.mdc-data-table__row--selected):hover {
      background-color: rgba(var(--rgb-primary-text-color), 0.04);
    }
    .clickable {
      cursor: pointer;
    }
    .total .mdc-data-table__cell {
      border-top: 1px solid var(--divider-color);
      font-weight: var(--ha-font-weight-medium);
    }
    ha-card {
      max-height: 100%;
      overflow: auto;
    }
    .card-header {
      padding-bottom: 0;
    }
    /* Before the energy preferences are known: as tall as the header row
       and three sources (212px). Others are remembered once seen. */
    .loading {
      height: 180px;
      margin: 16px;
    }
    .content {
      padding: 16px;
    }
    .has-header {
      padding-top: 0;
    }
    .cell-bullet {
      box-sizing: border-box;
      width: 48px;
      padding-right: 0;
      padding-inline-end: 0;
      padding-inline-start: 16px;
      direction: var(--direction);
    }
    .bullet {
      border-width: 1px;
      border-style: solid;
      border-radius: var(--ha-border-radius-sm);
      height: 16px;
      width: 32px;
    }
    .mdc-data-table__cell--numeric {
      text-align: var(--float-end);
      direction: ltr;
      white-space: nowrap;
      width: 1%;
    }
    .compare {
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s);
    }
    .mdc-data-table__header-cell .compare {
      font-weight: var(--ha-font-weight-normal);
      white-space: normal;
    }
    .mdc-data-table__header-cell--numeric {
      text-align: var(--float-end);
      white-space: nowrap;
      width: 1%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-energy-sources-table-card": HuiEnergySourcesTableCard;
  }
}
