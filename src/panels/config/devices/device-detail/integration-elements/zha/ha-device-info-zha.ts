import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import "../../../../../../components/ha-expansion-panel";
import { apiContext } from "../../../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import type { ZHADevice } from "../../../../../../data/zha";
import { fetchZHADevice, ZHADeviceType } from "../../../../../../data/zha";
import { haStyle } from "../../../../../../resources/styles";
import {
  computeZHADeviceType,
  formatAsPaddedHex,
  formatGreenPowerSrcId,
} from "../../../../integrations/integration-panels/zha/functions";

@customElement("ha-device-info-zha")
export class HaDeviceInfoZha extends LitElement {
  @property({ attribute: false }) public device!: DeviceRegistryEntry;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _zhaDevice?: ZHADevice;

  protected updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    if (changedProperties.has("device")) {
      const zigbeeConnection = this.device.connections.find(
        (conn) => conn[0] === "zigbee"
      );
      if (!zigbeeConnection) {
        return;
      }
      fetchZHADevice(this._api.callWS, zigbeeConnection[1]).then((device) => {
        this._zhaDevice = device;
      });
    }
  }

  protected render() {
    if (!this._zhaDevice) {
      return nothing;
    }
    const srcId = formatGreenPowerSrcId(this._zhaDevice);
    return html`
      <ha-expansion-panel header="Zigbee info">
        ${
          this._zhaDevice.device_type !== ZHADeviceType.GreenPower
            ? html`<div>Nwk: ${formatAsPaddedHex(this._zhaDevice.nwk)}</div>`
            : srcId
              ? html`<div>
                  ${this._localize("ui.panel.config.zha.device_page.src_id")}:
                  ${srcId}
                </div>`
              : html`<div>IEEE: ${this._zhaDevice.ieee}</div>`
        }
        <div>
          Device Type: ${computeZHADeviceType(this._zhaDevice, this._localize)}
        </div>
        <div>
          LQI:
          ${
            this._zhaDevice.lqi ||
            this._localize("ui.dialogs.zha_device_info.unknown")
          }
        </div>
        <div>
          RSSI:
          ${
            this._zhaDevice.rssi ||
            this._localize("ui.dialogs.zha_device_info.unknown")
          }
        </div>
        <div>
          ${this._localize("ui.dialogs.zha_device_info.last_seen")}:
          ${
            this._zhaDevice.last_seen ||
            this._localize("ui.dialogs.zha_device_info.unknown")
          }
        </div>
        <div>
          ${this._localize("ui.dialogs.zha_device_info.power_source")}:
          ${
            this._zhaDevice.power_source ||
            this._localize("ui.dialogs.zha_device_info.unknown")
          }
        </div>
        ${
          this._zhaDevice.quirk_applied
            ? html`
                <div>
                  ${this._localize("ui.dialogs.zha_device_info.quirk")}:
                  ${this._zhaDevice.quirk_class}
                </div>
              `
            : ""
        }
      </ha-expansion-panel>
    `;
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
    "ha-device-info-zha": HaDeviceInfoZha;
  }
}
