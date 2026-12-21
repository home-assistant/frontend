import { mdiWater } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeEntityStates } from "../../../../common/decorators/consume-context-entry";
import "../../../../components/ha-badge";
import "../../../../components/ha-svg-icon";
import { formatNumberWithUnit } from "../../../../common/number/format_number";
import { internationalizationContext } from "../../../../data/context";
import type { EnergyData } from "../../../../data/energy";
import { computeTotalFlowRate } from "../../../../data/energy";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import type { HomeAssistantInternationalization } from "../../../../types";
import type { LovelaceBadge } from "../../types";
import type { WaterTotalBadgeConfig } from "../types";

@customElement("hui-water-total-badge")
export class HuiWaterTotalBadge extends LitElement implements LovelaceBadge {
  @state()
  @consumeEntityStates({ entityIdPath: ["_trackedEntityIds"] })
  private _states?: Record<string, HassEntityState>;

  // Read by @consumeEntityStates
  protected get _trackedEntityIds(): string[] | undefined {
    return this._data?.prefs.energy_sources.flatMap((source) =>
      source.type === "water" && source.stat_rate ? [source.stat_rate] : []
    );
  }

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: HomeAssistantInternationalization;

  @state() private _config?: WaterTotalBadgeConfig;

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

  public setConfig(config: WaterTotalBadgeConfig): void {
    this._config = config;
  }

  protected render() {
    if (!this._config || !this._data || !this._i18n) {
      return nothing;
    }

    const { value, unit } = computeTotalFlowRate(
      "water",
      this._data.prefs,
      this._states ?? {}
    );
    const displayValue = formatNumberWithUnit(value, unit, this._i18n.locale, {
      maximumFractionDigits: 1,
    });

    const name =
      this._config.title ||
      this._i18n.localize("ui.panel.lovelace.cards.energy.water_total_title");

    return html`
      <ha-badge .label=${name}>
        <ha-svg-icon slot="icon" .path=${mdiWater}></ha-svg-icon>
        ${displayValue}
      </ha-badge>
    `;
  }

  static styles = css`
    ha-badge {
      --badge-color: var(--energy-water-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-water-total-badge": HuiWaterTotalBadge;
  }
}
