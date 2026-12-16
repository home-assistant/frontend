import type { Connection } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-button";
import "../../../../../components/ha-card";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/list/ha-list-base";
import { connectionContext } from "../../../../../data/context";
import type {
  ZWaveJSClient,
  ZWaveJSNetwork,
} from "../../../../../data/zwave_js";
import {
  fetchZwaveNetworkStatus,
  InclusionState,
} from "../../../../../data/zwave_js";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistantConnection, Route } from "../../../../../types";
import { showZWaveJSRebuildNetworkRoutesDialog } from "./dialog-zwave_js-rebuild-network-routes/show-dialog-zwave_js-rebuild-network-routes";
import { showZWaveJSRemoveNodeDialog } from "./show-dialog-zwave_js-remove-node";

@customElement("zwave_js-options-page")
class ZWaveJSOptionsPage extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public configEntryId!: string;

  @state() private _network?: ZWaveJSNetwork;

  @state() private _status?: ZWaveJSClient["state"];

  protected async firstUpdated() {
    if (this._connection && this.configEntryId) {
      const network = await fetchZwaveNetworkStatus(this._connection, {
        entry_id: this.configEntryId,
      });
      this._network = network;
      this._status = network.client.state;
    }
  }

  protected render() {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._localize(
          "ui.panel.config.zwave_js.dashboard.options_title"
        )}
        back-path="/config/zwave_js/dashboard?config_entry=${
          this.configEntryId
        }"
      >
        <div class="container">
          <ha-card>
            ${
              this._network
                ? html`<ha-list-base>
                    <ha-list-item-base wrap-headline wrap-supporting-text>
                      <span slot="headline">
                        ${this._localize(
                          "ui.panel.config.zwave_js.common.rebuild_network_routes"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${this._localize(
                          "ui.panel.config.zwave_js.dashboard.rebuild_routes_description"
                        )}
                      </span>
                      <ha-button
                        appearance="plain"
                        slot="end"
                        size="s"
                        @click=${this._rebuildNetworkRoutesClicked}
                        .disabled=${this._status === "disconnected"}
                      >
                        ${this._localize(
                          "ui.panel.config.zwave_js.dashboard.rebuild_routes_action"
                        )}
                      </ha-button>
                    </ha-list-item-base>
                    <ha-list-item-base wrap-headline wrap-supporting-text>
                      <span slot="headline">
                        ${this._localize(
                          "ui.panel.config.zwave_js.common.remove_node"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${this._localize(
                          "ui.panel.config.zwave_js.dashboard.remove_node_description"
                        )}
                      </span>
                      <ha-button
                        appearance="plain"
                        slot="end"
                        size="s"
                        @click=${this._removeNodeClicked}
                        .disabled=${
                          this._status !== "connected" ||
                          (this._network?.controller.inclusion_state !==
                            InclusionState.Idle &&
                            this._network?.controller.inclusion_state !==
                              InclusionState.SmartStart)
                        }
                      >
                        ${this._localize(
                          "ui.panel.config.zwave_js.dashboard.remove_node_action"
                        )}
                      </ha-button>
                    </ha-list-item-base>
                  </ha-list-base>`
                : nothing
            }
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _rebuildNetworkRoutesClicked() {
    showZWaveJSRebuildNetworkRoutesDialog(this, {
      entry_id: this.configEntryId,
    });
  }

  private _removeNodeClicked() {
    showZWaveJSRemoveNodeDialog(this, {
      entryId: this.configEntryId,
      skipConfirmation:
        this._network?.controller.inclusion_state === InclusionState.Excluding,
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter) var(--ha-space-4);
        }

        ha-card {
          max-width: var(--ha-content-width-narrow);
          margin: auto;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave_js-options-page": ZWaveJSOptionsPage;
  }
}
