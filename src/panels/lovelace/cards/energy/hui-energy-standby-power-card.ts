import "@home-assistant/components/info-button";
import { mdiPowerSleep } from "@mdi/js";
import { startOfDay } from "date-fns";
import type { HassConfig, HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { fireEvent } from "../../../../common/dom/fire_event";
import { consume } from "../../../../common/decorators/consume";
import { calcDate } from "../../../../common/datetime/calc_date";
import { formatDateShort } from "../../../../common/datetime/format_date";
import {
  formatNumber,
  formatNumberWithUnit,
} from "../../../../common/number/format_number";
import "../../../../components/ha-alert";
import "../../../../components/ha-card";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-tooltip";
import "../../../../components/tile/ha-tile-icon";
import "../../../../components/tile/ha-tile-info";
import {
  apiContext,
  configContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type { EnergyData } from "../../../../data/energy";
import {
  computeEnergyDeviceLabels,
  validateEnergyCollectionKey,
} from "../../../../data/energy";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import type { StandbyPower } from "../../../../data/energy_standby";
import {
  calculateGridImportPrice,
  computeStandbyPowerFromStatistics,
  fetchStandbyPowerStatistics,
  getStandbyPowerStatisticIds,
  getStandbyPowerWindow,
  STANDBY_FALLBACK_DAYS,
  STANDBY_LOWEST_HOURS,
  STANDBY_MIN_DAYS,
  STANDBY_MIN_PERIOD_DAYS,
} from "../../../../data/energy_standby";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../../../types";
import type { LovelaceCard } from "../../types";
import type { EnergyStandbyPowerCardConfig } from "../types";

interface StandbyPowerResult {
  start: Date;
  end: Date;
  standby?: StandbyPower;
  /** Average grid price per kWh in the same days. */
  price?: number;
  /** The statistics could not be fetched. */
  error?: boolean;
  /** Standby power in W of the period compared with. */
  comparePower?: number;
  labels: Record<string, string>;
}

// Devices under this many watts are not listed
const MIN_DEVICE_POWER = 0.5;

const MAX_DEVICES = 6;

@customElement("hui-energy-standby-power-card")
export class HuiEnergyStandbyPowerCard
  extends LitElement
  implements LovelaceCard
{
  public static async getConfigElement() {
    await import("../../editor/config-elements/hui-energy-graph-card-editor");
    return document.createElement("hui-energy-graph-card-editor");
  }

  public static getStubConfig(
    _hass: HomeAssistant,
    _entities: string[],
    _entitiesFill: string[]
  ): EnergyStandbyPowerCardConfig {
    return {
      type: "energy-standby-power",
    };
  }

  @state() private _config?: EnergyStandbyPowerCardConfig;

  @state() private _data?: EnergyData;

  @state() private _result?: StandbyPowerResult;

  private _fetchKey?: string;

  // Stays subscribed while hidden, to show up once grid import is configured
  public connectedWhileHidden = true;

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

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntityStates;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  constructor() {
    super();
    new EnergyCollectionController(this, {
      config: () => this._config,
      onData: (data) => {
        this._data = data;
        this._fetchStandbyPower(data);
      },
      loading: () => this._hasGridImport() && !this._result,
    });
  }

  public getCardSize(): number {
    return 3;
  }

  public setConfig(config: EnergyStandbyPowerCardConfig): void {
    if (config.collection_key) {
      validateEnergyCollectionKey(config.collection_key);
    }
    this._config = config;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    if (changedProps.has("_data") && this._data) {
      const visible = this._hasGridImport();
      if (this.hidden === visible) {
        this.hidden = !visible;
        fireEvent(this, "card-visibility-changed", { value: visible });
      }
    }
  }

  private _hasGridImport(): boolean {
    return (
      !this._data ||
      this._data.prefs.energy_sources.some(
        (source) => source.type === "grid" && !!source.stat_energy_from
      )
    );
  }

  private async _fetchStandbyPower(data: EnergyData): Promise<void> {
    if (!this._hasGridImport()) {
      this._fetchKey = undefined;
      this._result = undefined;
      return;
    }
    const locale = this._i18n.locale;
    const config = this._hassConfig;
    const window = getStandbyPowerWindow(data.start, data.end, locale, config);
    // A widened window overlaps the one of the period compared with
    const compareWindow =
      data.startCompare && data.endCompare && !window.widened
        ? getStandbyPowerWindow(
            data.startCompare,
            data.endCompare,
            locale,
            config
          )
        : undefined;
    const statIds = getStandbyPowerStatisticIds(data.prefs, data.info);

    const fetchKey = [
      window.start.getTime(),
      window.end.getTime(),
      compareWindow?.start.getTime(),
      compareWindow?.end.getTime(),
      ...statIds,
      JSON.stringify(data.prefs.device_consumption),
    ].join();
    if (fetchKey === this._fetchKey) {
      return;
    }
    this._fetchKey = fetchKey;
    this._result = undefined;

    const fetch = (start: Date, end: Date) =>
      fetchStandbyPowerStatistics(this._api.callWS, data, start, end, statIds);
    const options = {
      getDayKey: (timestamp: number) =>
        calcDate(new Date(timestamp), startOfDay, locale, config).getTime(),
    };

    let result: StandbyPowerResult = {
      start: window.start,
      end: window.end,
      labels: {},
    };
    try {
      const [stats, statsCompare] = await Promise.all([
        fetch(window.start, window.end),
        compareWindow
          ? fetch(compareWindow.start, compareWindow.end)
          : undefined,
      ]);
      result = {
        ...result,
        standby: computeStandbyPowerFromStatistics(data, stats, options),
        price: calculateGridImportPrice(data.prefs, data.info, stats),
        comparePower: statsCompare
          ? computeStandbyPowerFromStatistics(data, statsCompare, options)
              ?.power
          : undefined,
        labels: computeEnergyDeviceLabels(
          this._states,
          this._formatters.formatEntityName,
          data.prefs.device_consumption,
          data.statsMetadata
        ),
      };
    } catch (_err) {
      result.error = true;
    }
    if (fetchKey === this._fetchKey) {
      this._result = result;
      if (result.error) {
        // Fetch again on the next energy data update
        this._fetchKey = undefined;
      }
    }
  }

  protected render() {
    if (!this._config || !this._hasGridImport()) {
      return nothing;
    }

    const localize = this._i18n.localize;
    const locale = this._i18n.locale;
    const title =
      this._config.title ||
      localize("ui.panel.lovelace.cards.energy.standby_power.title");

    const header = (secondary?: string) => html`
      <div class="header">
        <ha-tile-icon>
          <ha-svg-icon slot="icon" .path=${mdiPowerSleep}></ha-svg-icon>
        </ha-tile-icon>
        <ha-tile-info>
          <span slot="primary">${title}</span>
          ${
            secondary
              ? html`<span slot="secondary">${secondary}</span>`
              : nothing
          }
        </ha-tile-info>
      </div>
    `;

    if (!this._data || !this._result) {
      return html`
        <ha-card>
          ${header(localize("ui.panel.lovelace.cards.energy.loading"))}
          <div class="loading" data-skeleton="block"></div>
        </ha-card>
      `;
    }

    const { standby, price, comparePower, labels, start, end } = this._result;

    if (this._result.error) {
      return html`
        <ha-card>
          ${header()}
          <ha-alert alert-type="error">
            ${localize(
              "ui.panel.lovelace.cards.energy.standby_power.load_error"
            )}
          </ha-alert>
        </ha-card>
      `;
    }

    if (!standby) {
      return html`
        <ha-card>
          ${header(
            localize(
              "ui.panel.lovelace.cards.energy.standby_power.not_enough_data",
              { days: STANDBY_MIN_DAYS }
            )
          )}
        </ha-card>
      `;
    }

    const formatPower = (value: number) =>
      formatNumberWithUnit(value, "W", locale, {
        maximumFractionDigits: value < 10 ? 1 : 0,
      });
    const formatCurrency = (value: number, digits: number) =>
      formatNumber(value, locale, {
        style: "currency",
        currency: this._hassConfig.currency!,
        maximumFractionDigits: digits,
      });

    const difference =
      comparePower === undefined
        ? undefined
        : Math.round(standby.power - comparePower);

    const devices = Object.entries(standby.devices)
      .filter(([_id, power]) => power >= MIN_DEVICE_POWER)
      .sort((a, b) => b[1] - a[1]);
    const shown = devices.slice(0, MAX_DEVICES);
    const other = devices
      .slice(MAX_DEVICES)
      .reduce((sum, [_id, power]) => sum + power, 0);
    const rows: { label: string; power: number; untracked?: boolean }[] =
      shown.map(([id, power]) => ({ label: labels[id] ?? id, power }));
    if (other >= MIN_DEVICE_POWER) {
      rows.push({
        label: localize(
          "ui.panel.lovelace.cards.energy.standby_power.other_devices"
        ),
        power: other,
      });
    }
    if (rows.length && standby.untracked >= MIN_DEVICE_POWER) {
      rows.push({
        label: localize(
          "ui.panel.lovelace.cards.energy.standby_power.untracked"
        ),
        power: standby.untracked,
        untracked: true,
      });
    }
    const maxPower = Math.max(standby.power, ...rows.map((row) => row.power));

    return html`
      <ha-card>
        ${header(
          localize("ui.panel.lovelace.cards.energy.standby_power.based_on", {
            days: standby.days,
            start: formatDateShort(start, locale, this._hassConfig),
            // The end is the first moment after the last day
            end: formatDateShort(
              new Date(end.getTime() - 1),
              locale,
              this._hassConfig
            ),
          })
        )}
        <hac-info-button
          id="info"
          placement="bottom-end"
          .accessibleLabel=${localize(
            "ui.panel.lovelace.cards.energy.standby_power.about"
          )}
        >
          ${localize("ui.panel.lovelace.cards.energy.standby_power.info", {
            hours: STANDBY_LOWEST_HOURS,
            min_days: STANDBY_MIN_PERIOD_DAYS,
            fallback_days: STANDBY_FALLBACK_DAYS,
          })}
        </hac-info-button>

        <div class="value">
          <span class="power">${formatPower(standby.power)}</span>
          ${
            difference === undefined
              ? nothing
              : html`<span
                  class="difference ${
                    difference > 0 ? "higher" : difference < 0 ? "lower" : ""
                  }"
                >
                  ${localize(
                    `ui.panel.lovelace.cards.energy.standby_power.compare_${
                      difference > 0
                        ? "higher"
                        : difference < 0
                          ? "lower"
                          : "same"
                    }`,
                    { value: formatPower(Math.abs(difference)) }
                  )}
                </span>`
          }
        </div>

        <div class="facts">
          <div class="fact">
            <span class="fact-value">
              ${formatNumberWithUnit(standby.energyPerYear, "kWh", locale, {
                maximumFractionDigits: 0,
              })}
            </span>
            <span class="fact-label">
              ${localize(
                "ui.panel.lovelace.cards.energy.standby_power.per_year"
              )}
            </span>
          </div>
          ${
            price === undefined
              ? nothing
              : html`<div class="fact" id="cost" tabindex="0">
                    <span class="fact-value">
                      ${formatCurrency(standby.energyPerYear * price, 0)}
                    </span>
                    <span class="fact-label">
                      ${localize(
                        "ui.panel.lovelace.cards.energy.standby_power.per_year"
                      )}
                    </span>
                  </div>
                  <ha-tooltip
                    trigger="hover focus click"
                    for="cost"
                    placement="top"
                  >
                    ${localize(
                      "ui.panel.lovelace.cards.energy.standby_power.cost_info",
                      { price: formatCurrency(price, 3) }
                    )}
                  </ha-tooltip>`
          }
          ${
            standby.share === undefined
              ? nothing
              : html`<div class="fact">
                  <span class="fact-value">
                    ${formatNumberWithUnit(standby.share * 100, "%", locale, {
                      maximumFractionDigits: 0,
                    })}
                  </span>
                  <span class="fact-label">
                    ${localize(
                      "ui.panel.lovelace.cards.energy.standby_power.share"
                    )}
                  </span>
                </div>`
          }
        </div>

        ${
          rows.length
            ? html`<div class="devices">
                ${rows.map(
                  (row) => html`
                    <div class="device ${row.untracked ? "untracked" : ""}">
                      <span class="device-name" title=${row.label}>
                        ${row.label}
                      </span>
                      <span class="device-power">
                        ${formatPower(row.power)}
                      </span>
                      <div class="device-bar">
                        <div
                          style=${styleMap({
                            width: `${(row.power / maxPower) * 100}%`,
                          })}
                        ></div>
                      </div>
                    </div>
                  `
                )}
              </div>`
            : nothing
        }
      </ha-card>
    `;
  }

  static styles = css`
    :host([hidden]) {
      display: none;
    }

    ha-card {
      height: 100%;
      display: flex;
      flex-direction: column;
      position: relative;
    }

    .header {
      display: flex;
      align-items: center;
      padding: var(--ha-space-3);
      padding-inline-end: var(--ha-space-8);
      gap: var(--ha-space-3);
      min-width: 0;
    }

    ha-tile-icon {
      --tile-icon-color: var(--state-inactive-color);
    }

    #info {
      position: absolute;
      top: var(--ha-space-1);
      inset-inline-end: var(--ha-space-1);
    }

    ha-alert {
      display: block;
      margin: 0 var(--ha-space-3) var(--ha-space-3);
    }

    .loading {
      height: 96px;
      margin: 0 var(--ha-space-3) var(--ha-space-4);
      border-radius: var(--ha-border-radius-lg);
    }

    .value {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: var(--ha-space-1) var(--ha-space-3);
      padding: 0 var(--ha-space-4);
    }

    .power {
      font-size: var(--ha-font-size-4xl);
      line-height: var(--ha-line-height-condensed);
      font-weight: var(--ha-font-weight-medium);
      color: var(--primary-text-color);
    }

    .difference {
      font-size: var(--ha-font-size-s);
      color: var(--secondary-text-color);
    }

    .difference.lower {
      color: var(--success-color);
    }

    .difference.higher {
      color: var(--warning-color);
    }

    .facts {
      display: flex;
      gap: var(--ha-space-2);
      padding: var(--ha-space-3) var(--ha-space-4) var(--ha-space-4);
    }

    .fact {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    #cost:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
      border-radius: var(--ha-border-radius-sm);
    }

    .fact-value {
      font-size: var(--ha-font-size-l);
      font-weight: var(--ha-font-weight-medium);
      color: var(--primary-text-color);
      white-space: nowrap;
    }

    .fact-label {
      font-size: var(--ha-font-size-s);
      color: var(--secondary-text-color);
    }

    .devices {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-2);
      padding: var(--ha-space-3) var(--ha-space-4) var(--ha-space-4);
      border-top: var(--ha-border-width-sm) solid var(--divider-color);
    }

    .device {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: var(--ha-space-1) var(--ha-space-2);
      font-size: var(--ha-font-size-m);
    }

    .device-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .device-power {
      color: var(--secondary-text-color);
    }

    .device-bar {
      grid-column: 1 / -1;
      height: 6px;
      border-radius: var(--ha-border-radius-pill);
      background-color: var(--ha-color-fill-neutral-quiet-resting);
      overflow: hidden;
    }

    .device-bar div {
      height: 100%;
      border-radius: var(--ha-border-radius-pill);
      background-color: var(--energy-grid-consumption-color);
    }

    .device.untracked .device-bar div {
      background-color: var(--state-inactive-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-energy-standby-power-card": HuiEnergyStandbyPowerCard;
  }
}
