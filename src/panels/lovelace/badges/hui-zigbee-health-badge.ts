import type { ContextType } from "@lit/context";
import { mdiZigbee } from "@mdi/js";
import type { HassEntities } from "home-assistant-js-websocket";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../../common/decorators/consume-context-entry";
import { navigate } from "../../../common/navigate";
import "../../../components/ha-badge";
import "../../../components/ha-svg-icon";
import {
  apiContext,
  devicesContext,
  internationalizationContext,
  statesContext,
} from "../../../data/context";
import type { ZHADevice } from "../../../data/zha";
import { fetchDevices } from "../../../data/zha";
import type {
  DeviceReadings,
  HealthStatus,
} from "../../config/integrations/integration-panels/zha/network-health";
import {
  batteryLevel,
  deviceEntityIds,
  findings,
  healthSummary,
  managedDevices,
  neighborLinkQualities,
} from "../../config/integrations/integration-panels/zha/network-health";
import { actionHandler } from "../common/directives/action-handler-directive";
import type { LovelaceBadge } from "../types";
import type { ZigbeeHealthBadgeConfig } from "./types";

/** Same cadence as the network health page, so both tell the same story. */
const DEVICE_REFRESH_INTERVAL = 60000;

const NETWORK_HEALTH_PATH = "/config/zha/network-health";

const STATUS_COLOR: Record<HealthStatus | "unavailable", string> = {
  attention: "var(--error-color)",
  worth_a_look: "var(--warning-color)",
  healthy: "var(--success-color)",
  unavailable: "var(--error-color)",
};

/**
 * Sums up the ZHA network health page in one badge. The maintenance view
 * only adds it for admins, as the ZHA device list is admin only. When the
 * list cannot be loaded, the badge shows ZHA as unavailable.
 */
@customElement("hui-zigbee-health-badge")
export class HuiZigbeeHealthBadge extends LitElement implements LovelaceBadge {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api?: ContextType<typeof apiContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _haDevices?: ContextType<typeof devicesContext>;

  @state() private _config?: ZigbeeHealthBadgeConfig;

  @state() private _devices?: ZHADevice[];

  @state() private _unavailable = false;

  /**
   * The battery sensors of the ZHA devices, the only states the badge reads.
   * Other state changes leave this record as it was, so they do not re-render
   * the badge.
   */
  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: HuiZigbeeHealthBadge, states: HassEntities) {
      const tracked: HassEntities = {};
      for (const entityId of deviceEntityIds(this._devices ?? [])) {
        const stateObj = states?.[entityId];
        if (stateObj?.attributes.device_class === "battery") {
          tracked[entityId] = stateObj;
        }
      }
      return preserveUnchangedEntityStatesRecord(this._batteryStates, tracked);
    },
    watch: ["_devices"],
  })
  private _batteryStates: HassEntities = {};

  private _refreshInterval?: number;

  public setConfig(config: ZigbeeHealthBadgeConfig): void {
    this._config = config;
  }

  protected firstUpdated(): void {
    this._loadDevices();
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._loadDevices();
    }
    this._refreshInterval = window.setInterval(
      () => this._loadDevices(),
      DEVICE_REFRESH_INTERVAL
    );
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._refreshInterval) {
      window.clearInterval(this._refreshInterval);
      this._refreshInterval = undefined;
    }
  }

  private async _loadDevices(): Promise<void> {
    if (!this._api) {
      return;
    }
    try {
      this._devices = await fetchDevices(this._api.callWS);
      this._unavailable = false;
    } catch (_err: unknown) {
      // ZHA is loaded but its API is not, e.g. when the radio cannot start.
      // Say so instead of hiding the badge or keeping a stale "Healthy".
      this._devices = undefined;
      this._unavailable = true;
    }
  }

  private _links = memoizeOne(neighborLinkQualities);

  private _readings: DeviceReadings = {
    batteryLevel: (device) => batteryLevel(device, this._batteryStates),
    isDisabled: (device) =>
      Boolean(this._haDevices?.[device.device_reg_id]?.disabled_by),
    // Telling an unfinished setup from a device whose entities are all
    // disabled takes the full entity registry, which the dashboard does not
    // load. The network health page makes that check, so the badge skips it.
    hasRegisteredEntities: () => true,
  };

  private _handleAction(): void {
    navigate(NETWORK_HEALTH_PATH);
  }

  protected render() {
    if (
      !this._config ||
      !this._i18n ||
      (!this._devices && !this._unavailable)
    ) {
      return nothing;
    }

    const summary = this._devices
      ? healthSummary(
          findings(
            managedDevices(this._devices),
            this._readings,
            this._links(this._devices)
          )
        )
      : { status: "unavailable" as const, count: 0 };
    const localize = this._i18n.localize;
    const name = localize(
      "ui.panel.lovelace.strategy.maintenance.zigbee_health.name"
    );

    return html`
      <ha-badge
        type="button"
        .label=${name}
        style=${styleMap({ "--badge-color": STATUS_COLOR[summary.status] })}
        @action=${this._handleAction}
        .actionHandler=${actionHandler()}
      >
        <ha-svg-icon slot="icon" .path=${mdiZigbee}></ha-svg-icon>
        ${localize(
          `ui.panel.lovelace.strategy.maintenance.zigbee_health.${summary.status}`,
          { count: summary.count }
        )}
      </ha-badge>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-zigbee-health-badge": HuiZigbeeHealthBadge;
  }
}
