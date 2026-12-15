import type { Connection } from "home-assistant-js-websocket";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-card";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/list/ha-list-base";
import { connectionContext } from "../../../../../data/context";
import type { ZWaveJSNetwork } from "../../../../../data/zwave_js";
import {
  fetchZwaveNetworkStatus,
  RFRegion,
} from "../../../../../data/zwave_js";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistantConnection, Route } from "../../../../../types";
import { formatHomeIdAsHex } from "./functions";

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

@customElement("zwave_js-network-info-page")
class ZWaveJSNetworkInfoPage extends LitElement {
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

  protected async firstUpdated() {
    if (this._connection && this.configEntryId) {
      this._network = await fetchZwaveNetworkStatus(this._connection, {
        entry_id: this.configEntryId,
      });
    }
  }

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._localize(
          "ui.panel.config.zwave_js.dashboard.network_info_title"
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
                    <ha-list-item-base wrap-supporting-text>
                      <span slot="headline">
                        ${this._localize(
                          "ui.panel.config.zwave_js.dashboard.home_id"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${
                          this._network.controller.home_id !== null
                            ? formatHomeIdAsHex(
                                this._network.controller.home_id
                              )
                            : nothing
                        }
                      </span>
                    </ha-list-item-base>
                    <ha-list-item-base wrap-supporting-text>
                      <span slot="headline">
                        ${this._localize(
                          "ui.panel.config.zwave_js.dashboard.rf_region"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${this._localizeRFRegion(
                          this._network.controller.rf_region
                        )}
                      </span>
                    </ha-list-item-base>
                    <ha-list-item-base wrap-supporting-text>
                      <span slot="headline">
                        ${this._localize(
                          "ui.panel.config.zwave_js.dashboard.driver_version"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${this._network.client.driver_version}
                      </span>
                    </ha-list-item-base>
                    <ha-list-item-base wrap-supporting-text>
                      <span slot="headline">
                        ${this._localize(
                          "ui.panel.config.zwave_js.dashboard.server_version"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${this._network.client.server_version}
                      </span>
                    </ha-list-item-base>
                    <ha-list-item-base wrap-supporting-text>
                      <span slot="headline">
                        ${this._localize(
                          "ui.panel.config.zwave_js.dashboard.server_url"
                        )}
                      </span>
                      <span slot="supporting-text">
                        ${this._network.client.ws_server_url}
                      </span>
                    </ha-list-item-base>
                  </ha-list-base>`
                : nothing
            }
          </ha-card>
        </div>
      </hass-subpage>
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
    return this._localize(
      `ui.panel.config.zwave_js.rf_regions.${key ?? "unknown"}`
    );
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

        ha-list-item-base::part(supporting-text) {
          font-size: var(--ha-font-size-m);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave_js-network-info-page": ZWaveJSNetworkInfoPage;
  }
}
