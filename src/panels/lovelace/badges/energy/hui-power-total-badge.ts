import { mdiHomeLightningBolt } from "@mdi/js";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { formatNumberWithUnit } from "../../../../common/number/format_number";
import "../../../../components/ha-badge";
import "../../../../components/ha-svg-icon";
import {
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type { EnergyData, EnergyPreferences } from "../../../../data/energy";
import { getPowerFromState } from "../../../../data/energy";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import type { HomeAssistantInternationalization } from "../../../../types";
import type { LovelaceBadge } from "../../types";
import type { PowerTotalBadgeConfig } from "../types";

@customElement("hui-power-total-badge")
export class HuiPowerTotalBadge extends LitElement implements LovelaceBadge {
  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: HuiPowerTotalBadge, states) {
      const tracked: HassEntityStates = {};
      this._data?.prefs.energy_sources.forEach((source) => {
        if (
          (source.type === "solar" ||
            source.type === "home" ||
            source.type === "grid" ||
            source.type === "battery") &&
          source.stat_rate &&
          states?.[source.stat_rate]
        ) {
          tracked[source.stat_rate] = states[source.stat_rate];
        }
      });
      return preserveUnchangedEntityStatesRecord(this._states, tracked);
    },
    watch: ["_data"],
  })
  private _states: HassEntityStates = {};

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: HomeAssistantInternationalization;

  @state() private _config?: PowerTotalBadgeConfig;

  @state() private _data?: EnergyData;

  constructor() {
    super();
    new EnergyCollectionController(this, {
      config: () => this._config,
      onData: (data) => {
        this._data = data;
      },
    });
  }

  public setConfig(config: PowerTotalBadgeConfig): void {
    this._config = config;
  }

  private _getCurrentPower(entityId: string): number {
    return getPowerFromState(this._states[entityId]) ?? 0;
  }

  private _computeTotalPower(prefs: EnergyPreferences): number {
    const homeSource = prefs.energy_sources.find(
      (source) => source.type === "home" && source.stat_rate
    );
    if (homeSource?.type === "home" && homeSource.stat_rate) {
      const home = getPowerFromState(this._states[homeSource.stat_rate]);
      if (home !== undefined) {
        return Math.max(0, home);
      }
    }
    let solar = 0;
    let fromGrid = 0;
    let toGrid = 0;
    let fromBattery = 0;
    let toBattery = 0;

    prefs.energy_sources.forEach((source) => {
      if (source.type === "solar" && source.stat_rate) {
        const value = this._getCurrentPower(source.stat_rate);
        if (value > 0) solar += value;
      } else if (source.type === "grid" && source.stat_rate) {
        const value = this._getCurrentPower(source.stat_rate);
        if (value > 0) fromGrid += value;
        else if (value < 0) toGrid += Math.abs(value);
      } else if (source.type === "battery" && source.stat_rate) {
        const value = this._getCurrentPower(source.stat_rate);
        if (value > 0) fromBattery += value;
        else if (value < 0) toBattery += Math.abs(value);
      }
    });

    const usedTotal = fromGrid + solar + fromBattery - toGrid - toBattery;
    return Math.max(0, usedTotal);
  }

  protected render() {
    if (!this._config || !this._data || !this._i18n) {
      return nothing;
    }

    const power = this._computeTotalPower(this._data.prefs);

    let displayValue: string;
    if (power >= 1000) {
      displayValue = formatNumberWithUnit(
        power / 1000,
        "kW",
        this._i18n.locale,
        {
          maximumFractionDigits: 2,
        }
      );
    } else {
      displayValue = formatNumberWithUnit(power, "W", this._i18n.locale, {
        maximumFractionDigits: 0,
      });
    }

    const name =
      this._config.title ||
      this._i18n.localize("ui.panel.lovelace.cards.energy.power_total_title");

    return html`
      <ha-badge>
        <ha-svg-icon slot="icon" .path=${mdiHomeLightningBolt}></ha-svg-icon>
        <span class="readout">
          <span class="label">${name}</span>
          <span class="value">${displayValue}</span>
        </span>
      </ha-badge>
    `;
  }

  static styles = css`
    :host {
      max-inline-size: 100%;
      --power-badge-size: var(--ha-badge-size, 36px);
    }

    ha-badge {
      --badge-color: var(--primary-color);
      --ha-badge-size: auto;
    }

    ha-svg-icon {
      flex-shrink: 0;
    }

    .readout {
      display: flex;
      flex-direction: column;
      justify-content: center;
      box-sizing: border-box;
      min-block-size: calc(
        var(--power-badge-size) - 2 * var(--ha-card-border-width, 1px)
      );
      padding-block: 1px;
      overflow-wrap: anywhere;
      text-align: start;
    }

    .label {
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s);
    }

    .value {
      font-size: var(--ha-badge-font-size, var(--ha-font-size-m));
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-power-total-badge": HuiPowerTotalBadge;
  }
}
