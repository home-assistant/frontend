import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import "../../../../../../components/ha-expansion-panel";
import type { ConfigEntry } from "../../../../../../data/config_entries";
import { getConfigEntries } from "../../../../../../data/config_entries";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import type { ZWaveJSNodeStatus } from "../../../../../../data/zwave_js";
import {
  fetchZwaveNetworkStatus,
  fetchZwaveNodeStatus,
  RFRegion,
  SecurityClass,
} from "../../../../../../data/zwave_js";
import { SubscribeMixin } from "../../../../../../mixins/subscribe-mixin";
import { haStyle } from "../../../../../../resources/styles";
import type { HomeAssistant } from "../../../../../../types";

const RF_REGION_TRANSLATION_KEYS = {
  [RFRegion.Europe]: "europe",
  [RFRegion.USA]: "usa",
  [RFRegion["Australia/New Zealand"]]: "australia_new_zealand",
  [RFRegion["Hong Kong"]]: "hong_kong",
  [RFRegion.India]: "india",
  [RFRegion.Israel]: "israel",
  [RFRegion.Russia]: "russia",
  [RFRegion.China]: "china",
  [RFRegion["USA (Long Range)"]]: "usa_long_range",
  [RFRegion["Europe (Long Range)"]]: "europe_long_range",
  [RFRegion.Japan]: "japan",
  [RFRegion.Korea]: "korea",
  [RFRegion.Unknown]: "unknown",
  [RFRegion["Default (EU)"]]: "default_eu",
} as const satisfies Record<RFRegion, string>;

@customElement("ha-device-info-zwave_js")
export class HaDeviceInfoZWaveJS extends SubscribeMixin(LitElement) {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public device!: DeviceRegistryEntry;

  @state() private _configEntry?: ConfigEntry;

  @state() private _multipleConfigEntries = false;

  @state() private _node?: ZWaveJSNodeStatus;

  @state() private _rfRegion?: RFRegion | null;

  public willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate(changedProperties);
    if (changedProperties.has("device")) {
      this._fetchNodeDetails();
    }
  }

  protected async _fetchNodeDetails() {
    if (!this.device) {
      return;
    }

    // This element is reused across devices, so drop results that arrive
    // after the page has moved to another device
    const deviceId = this.device.id;

    const configEntries = await getConfigEntries(this.hass, {
      domain: "zwave_js",
    });

    this._multipleConfigEntries = configEntries.length > 1;

    const configEntry = configEntries.find((entry) =>
      this.device.config_entries.includes(entry.entry_id)
    );

    if (!configEntry) {
      return;
    }

    this._configEntry = configEntry;

    const node = await fetchZwaveNodeStatus(this.hass, deviceId);
    if (this.device.id !== deviceId) {
      return;
    }
    this._node = node;
    this._rfRegion = undefined;

    // The RF region belongs to the adapter, so only its device shows it
    if (!node.is_controller_node) {
      return;
    }

    const network = await fetchZwaveNetworkStatus(this.hass.connection, {
      device_id: deviceId,
    });
    if (this.device.id === deviceId) {
      this._rfRegion = network.controller.rf_region;
    }
  }

  protected render() {
    if (!this._node) {
      return nothing;
    }
    return html`
      <ha-expansion-panel
        .header=${this.hass.localize(
          "ui.panel.config.zwave_js.device_info.zwave_info"
        )}
      >
        <div>
          ${
            this._multipleConfigEntries
              ? html`
                  <div>
                    ${this.hass.localize(
                      "ui.panel.config.zwave_js.common.source"
                    )}:
                    ${this._configEntry!.title}
                  </div>
                `
              : nothing
          }
          <div>
            ${this.hass.localize(
              "ui.panel.config.zwave_js.device_info.node_id"
            )}:
            ${this._node.node_id}
          </div>
          ${
            this._rfRegion !== undefined
              ? html`
                  <div>
                    ${this.hass.localize(
                      "ui.panel.config.zwave_js.device_info.rf_region"
                    )}:
                    ${this._localizeRFRegion(this._rfRegion)}
                  </div>
                `
              : nothing
          }
          ${
            !this._node.is_controller_node
              ? html`
                  <div>
                    ${this.hass.localize(
                      "ui.panel.config.zwave_js.device_info.node_ready"
                    )}:
                    ${
                      this._node.ready
                        ? this.hass.localize("ui.common.yes")
                        : this.hass.localize("ui.common.no")
                    }
                  </div>
                  <div>
                    ${this.hass.localize(
                      "ui.panel.config.zwave_js.device_info.highest_security"
                    )}:
                    ${
                      this._node.highest_security_class !== null
                        ? this.hass.localize(
                            `ui.panel.config.zwave_js.security_classes.${
                              SecurityClass[this._node.highest_security_class]
                            }.title`
                          )
                        : this._node.is_secure === false
                          ? this.hass.localize(
                              "ui.panel.config.zwave_js.security_classes.none.title"
                            )
                          : this.hass.localize(
                              "ui.panel.config.zwave_js.device_info.unknown"
                            )
                    }
                  </div>
                  <div>
                    ${this.hass.localize(
                      "ui.panel.config.zwave_js.device_info.zwave_plus"
                    )}:
                    ${
                      this._node.zwave_plus_version
                        ? this.hass.localize(
                            "ui.panel.config.zwave_js.device_info.zwave_plus_version",
                            { version: this._node.zwave_plus_version }
                          )
                        : this.hass.localize("ui.common.no")
                    }
                  </div>
                `
              : nothing
          }
        </div>
      </ha-expansion-panel>
    `;
  }

  private _localizeRFRegion(rfRegion: RFRegion | null): string {
    // Core sends null before the adapter reports a region, and zwave-js may
    // add regions this list doesn't know yet
    const key =
      rfRegion === null
        ? undefined
        : RF_REGION_TRANSLATION_KEYS[
            rfRegion as keyof typeof RF_REGION_TRANSLATION_KEYS
          ];
    return key
      ? this.hass.localize(`ui.panel.config.zwave_js.rf_regions.${key}`)
      : this.hass.localize("ui.panel.config.zwave_js.device_info.unknown");
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        h4 {
          margin-bottom: 4px;
        }
        div {
          word-break: break-all;
          margin-top: 2px;
        }
        ha-expansion-panel {
          --expansion-panel-summary-padding: 0;
          --expansion-panel-content-padding: 0;
          padding-top: 4px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-device-info-zwave_js": HaDeviceInfoZWaveJS;
  }
}
