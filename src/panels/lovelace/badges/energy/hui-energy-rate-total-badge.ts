import type { HassEntityStates } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../../../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeKeys } from "../../../../common/translations/localize";
import "../../../../components/ha-badge";
import "../../../../components/ha-svg-icon";
import { formatNumberWithUnit } from "../../../../common/number/format_number";
import {
  internationalizationContext,
  statesContext,
} from "../../../../data/context";
import type { EnergyData, MeteredResourceType } from "../../../../data/energy";
import {
  computeTotalFlowRate,
  computeTotalPower,
  formatPowerShort,
} from "../../../../data/energy";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import {
  ENERGY_RESOURCE_MAP,
  getResourceSources,
} from "../../../../data/energy-resources";
import type { HomeAssistantInternationalization } from "../../../../types";
import type { LovelaceBadge } from "../../types";
import type { RateTotalBadgeConfig } from "../types";

@customElement("hui-energy-rate-total-badge")
export class HuiEnergyRateTotalBadge
  extends LitElement
  implements LovelaceBadge
{
  /** The resource of the legacy badge types, which have none in their config */
  protected readonly defaultResource?: MeteredResourceType;

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: HuiEnergyRateTotalBadge, states) {
      const tracked: HassEntityStates = {};
      if (this._data && this._resource) {
        getResourceSources(this._data.prefs, this._resource).forEach(
          (source) => {
            if (source.stat_rate && states?.[source.stat_rate]) {
              tracked[source.stat_rate] = states[source.stat_rate];
            }
          }
        );
      }
      return preserveUnchangedEntityStatesRecord(this._states, tracked);
    },
    watch: ["_data", "_resource"],
  })
  private _states: HassEntityStates = {};

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: HomeAssistantInternationalization;

  @state() private _config?: RateTotalBadgeConfig;

  @state() private _resource?: MeteredResourceType;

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

  public setConfig(config: RateTotalBadgeConfig): void {
    const resource =
      ("resource" in config ? config.resource : undefined) ??
      this.defaultResource;
    if (!resource || !ENERGY_RESOURCE_MAP[resource]?.rateUnitClass) {
      throw new Error(`Unsupported resource: ${resource}`);
    }
    this._resource = resource;
    this._config = config;
  }

  protected render() {
    if (!this._config || !this._resource || !this._data || !this._i18n) {
      return nothing;
    }

    const definition = ENERGY_RESOURCE_MAP[this._resource];
    let displayValue: string;
    if (definition.rateUnitClass === "power") {
      displayValue = formatPowerShort(
        this._i18n.locale,
        computeTotalPower(this._resource, this._data.prefs, this._states)
      );
    } else {
      const { value, unit } = computeTotalFlowRate(
        this._resource,
        this._data.prefs,
        this._states
      );
      displayValue = formatNumberWithUnit(value, unit, this._i18n.locale, {
        maximumFractionDigits: 1,
      });
    }

    const name =
      this._config.title ||
      this._i18n.localize(
        `ui.panel.lovelace.cards.energy.${this._resource}_total_title` as LocalizeKeys
      );

    return html`
      <ha-badge
        .label=${name}
        style=${styleMap({ "--badge-color": `var(${definition.colorVar})` })}
      >
        <ha-svg-icon slot="icon" .path=${definition.icon}></ha-svg-icon>
        ${displayValue}
      </ha-badge>
    `;
  }
}

@customElement("hui-gas-total-badge")
class HuiGasTotalBadge extends HuiEnergyRateTotalBadge {
  protected readonly defaultResource = "gas";
}

@customElement("hui-water-total-badge")
class HuiWaterTotalBadge extends HuiEnergyRateTotalBadge {
  protected readonly defaultResource = "water";
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-energy-rate-total-badge": HuiEnergyRateTotalBadge;
    "hui-gas-total-badge": HuiGasTotalBadge;
    "hui-water-total-badge": HuiWaterTotalBadge;
  }
}
