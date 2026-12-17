import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import "../../../../../../components/ha-expansion-panel";
import type { ConfigEntry } from "../../../../../../data/config_entries";
import { getConfigEntries } from "../../../../../../data/config_entries";
import { apiContext } from "../../../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import type { ZWaveJSNodeStatus } from "../../../../../../data/zwave_js";
import {
  fetchZwaveNodeStatus,
  SecurityClass,
} from "../../../../../../data/zwave_js";
import { haStyle } from "../../../../../../resources/styles";

@customElement("ha-device-info-zwave_js")
export class HaDeviceInfoZWaveJS extends LitElement {
  @property({ attribute: false }) public device!: DeviceRegistryEntry;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _configEntry?: ConfigEntry;

  @state() private _multipleConfigEntries = false;

  @state() private _node?: ZWaveJSNodeStatus;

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

    const configEntries = await getConfigEntries(this._api, {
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

    this._node = await fetchZwaveNodeStatus(this._api.callWS, this.device.id);
  }

  protected render() {
    if (!this._node) {
      return nothing;
    }
    return html`
      <ha-expansion-panel
        .header=${this._localize(
          "ui.panel.config.zwave_js.device_info.zwave_info"
        )}
      >
        <div>
          ${
            this._multipleConfigEntries
              ? html`
                  <div>
                    ${this._localize("ui.panel.config.zwave_js.common.source")}:
                    ${this._configEntry!.title}
                  </div>
                `
              : nothing
          }
          <div>
            ${this._localize("ui.panel.config.zwave_js.device_info.node_id")}:
            ${this._node.node_id}
          </div>
          ${
            !this._node.is_controller_node
              ? html`
                  <div>
                    ${this._localize(
                      "ui.panel.config.zwave_js.device_info.node_ready"
                    )}:
                    ${
                      this._node.ready
                        ? this._localize("ui.common.yes")
                        : this._localize("ui.common.no")
                    }
                  </div>
                  <div>
                    ${this._localize(
                      "ui.panel.config.zwave_js.device_info.highest_security"
                    )}:
                    ${
                      this._node.highest_security_class !== null
                        ? this._localize(
                            `ui.panel.config.zwave_js.security_classes.${
                              SecurityClass[this._node.highest_security_class]
                            }.title`
                          )
                        : this._node.is_secure === false
                          ? this._localize(
                              "ui.panel.config.zwave_js.security_classes.none.title"
                            )
                          : this._localize(
                              "ui.panel.config.zwave_js.device_info.unknown"
                            )
                    }
                  </div>
                  <div>
                    ${this._localize(
                      "ui.panel.config.zwave_js.device_info.zwave_plus"
                    )}:
                    ${
                      this._node.zwave_plus_version
                        ? this._localize(
                            "ui.panel.config.zwave_js.device_info.zwave_plus_version",
                            { version: this._node.zwave_plus_version }
                          )
                        : this._localize("ui.common.no")
                    }
                  </div>
                `
              : nothing
          }
        </div>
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
    "ha-device-info-zwave_js": HaDeviceInfoZWaveJS;
  }
}
