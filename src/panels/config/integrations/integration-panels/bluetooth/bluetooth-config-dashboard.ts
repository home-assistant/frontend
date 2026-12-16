import type { ContextType } from "@lit/context";
import {
  mdiAccessPoint,
  mdiAlertCircleOutline,
  mdiBroadcast,
  mdiCheck,
  mdiCloseCircleOutline,
  mdiLinkVariant,
  mdiVectorPolyline,
} from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { transform } from "../../../../../common/decorators/transform";
import "../../../../../components/animation/ha-fade-in";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-card";
import "../../../../../components/ha-icon-next";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-nav";
import "../../../../../components/skeleton/ha-skeleton";
import "../../../../../components/skeleton/ha-skeleton-text";
import type {
  BluetoothAllocationsData,
  BluetoothDeviceData,
  BluetoothScannerState,
} from "../../../../../data/bluetooth";
import {
  getBluetoothAdapters,
  isScannerStateMismatch,
  subscribeBluetoothAdvertisements,
  subscribeBluetoothConnectionAllocations,
  subscribeBluetoothScannerState,
} from "../../../../../data/bluetooth";
import type { ConfigEntry } from "../../../../../data/config_entries";
import { ConnectionSubscriptionController } from "../../../../../data/connection-subscription-controller";
import { getConfigEntries } from "../../../../../data/config_entries";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  devicesContext,
  uiContext,
} from "../../../../../data/context";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantUI,
  Route,
} from "../../../../../types";
import { brandsUrl } from "../../../../../util/brands-url";
import { getWsErrorMessage } from "../../../../../util/ws-error";

@customElement("bluetooth-config-dashboard")
export class BluetoothConfigDashboard extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.auth.data.hassUrl,
  })
  private _hassUrl?: string;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: (value) => value?.themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices?: HomeAssistant["devices"];

  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @state() private _configEntries?: ConfigEntry[];

  @state() private _configEntriesError?: string;

  @state() private _connectionAllocationData: BluetoothAllocationsData[] = [];

  @state() private _scannerStates: Record<string, BluetoothScannerState> = {};

  @state() private _advertisementData: BluetoothDeviceData[] = [];

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeBluetoothConnectionAllocations(connection, (data) => {
          this._connectionAllocationData = data;
        }),
    });
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeBluetoothScannerState(connection, (scannerState) => {
          this._scannerStates = {
            ...this._scannerStates,
            [scannerState.source]: scannerState,
          };
        }),
    });
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeBluetoothAdvertisements(connection, (data) => {
          this._advertisementData = data;
        }),
    });
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this._loadConfigEntries();
  }

  private _loadConfigEntries = async (): Promise<void> => {
    this._configEntriesError = undefined;
    try {
      this._configEntries = await getConfigEntries(this._api, {
        domain: "bluetooth",
      });
    } catch (err: unknown) {
      this._configEntriesError =
        getWsErrorMessage(err) || this._localize("ui.common.unknown_error");
    }
  };

  private _getBluetoothAdapters = memoizeOne(getBluetoothAdapters);

  protected render(): TemplateResult {
    // The device registry is null until it has loaded.
    const adapterCount =
      this._configEntries && this._devices
        ? this._getBluetoothAdapters(this._devices, this._configEntries)
            .enabledDevices.length
        : undefined;
    const error = this._configEntriesError;
    const loading = adapterCount === undefined && !error;
    const totalSlots = this._connectionAllocationData.reduce(
      (sum, a) => sum + a.slots,
      0
    );
    const usedSlots = this._connectionAllocationData.reduce(
      (sum, a) => sum + (a.slots - a.free),
      0
    );
    const hasMismatch = Object.values(this._scannerStates).some(
      isScannerStateMismatch
    );
    const isOffline = adapterCount === 0;
    const status = isOffline ? "offline" : hasMismatch ? "warning" : "online";
    const statusIcon = isOffline
      ? mdiCloseCircleOutline
      : hasMismatch
        ? mdiAlertCircleOutline
        : mdiCheck;

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._localize("ui.panel.config.bluetooth.title")}
        back-path="/config/connectivity"
      >
        <div class="container">
          ${
            error
              ? html`<ha-alert alert-type="error" class="content">
                  ${error}
                  <ha-button
                    slot="action"
                    appearance="plain"
                    @click=${this._loadConfigEntries}
                  >
                    ${this._localize("ui.common.retry")}
                  </ha-button>
                </ha-alert>`
              : html`<ha-card class="content network-status">
                  <div class="card-content">
                    <div class="heading">
                      ${
                        loading
                          ? html`<ha-fade-in .duration=${300} easing="ease-in">
                              <ha-skeleton
                                class="status-icon"
                                role="progressbar"
                                aria-label=${this._localize("ui.common.loading")}
                              ></ha-skeleton>
                            </ha-fade-in>`
                          : html`<div class="icon ${status}">
                              <ha-svg-icon .path=${statusIcon}></ha-svg-icon>
                            </div>`
                      }
                      <div class="details">
                        ${
                          loading
                            ? this._renderTextSkeleton()
                            : this._localize(
                                `ui.panel.config.bluetooth.status_${status}`
                              )
                        }<br />
                        <small>
                          ${this._localize(
                            "ui.panel.config.bluetooth.connections_summary",
                            { used: usedSlots, total: totalSlots }
                          )}
                        </small>
                      </div>
                      <img
                        class="logo"
                        alt="Bluetooth"
                        crossorigin="anonymous"
                        referrerpolicy="no-referrer"
                        src=${brandsUrl(
                          {
                            domain: "bluetooth",
                            type: "icon",
                            darkOptimized: this._darkMode,
                          },
                          this._hassUrl
                        )}
                      />
                    </div>
                  </div>
                </ha-card>`
          }

          <ha-card class="network-card">
            <div class="card-header">
              ${this._localize("ui.panel.config.bluetooth.my_network")}
              <ha-button
                appearance="filled"
                href="/config/bluetooth/visualization"
              >
                <ha-svg-icon
                  slot="start"
                  .path=${mdiVectorPolyline}
                ></ha-svg-icon>
                ${this._localize("ui.panel.config.bluetooth.show_map")}
              </ha-button>
            </div>
            <div class="card-content network-card-content">
              <ha-list-nav
                .ariaLabel=${this._localize(
                  "ui.panel.config.bluetooth.my_network"
                )}
              >
                <ha-list-item-button href="/config/bluetooth/adapter-info">
                  <ha-svg-icon
                    slot="start"
                    .path=${mdiAccessPoint}
                  ></ha-svg-icon>
                  <div slot="headline">
                    ${
                      // A link needs its name, so no skeleton while loading
                      adapterCount === undefined
                        ? this._localize(
                            "ui.panel.config.bluetooth.adapter_info_title"
                          )
                        : this._localize(
                            "ui.panel.config.bluetooth.adapters_count",
                            { count: adapterCount }
                          )
                    }
                  </div>
                  <ha-icon-next slot="end"></ha-icon-next>
                </ha-list-item-button>

                <ha-list-item-button
                  href="/config/bluetooth/connection-monitor"
                >
                  <ha-svg-icon
                    slot="start"
                    .path=${mdiLinkVariant}
                  ></ha-svg-icon>
                  <div slot="headline">
                    ${this._localize(
                      "ui.panel.config.bluetooth.connections_count",
                      { count: usedSlots }
                    )}
                  </div>
                  <ha-icon-next slot="end"></ha-icon-next>
                </ha-list-item-button>

                <ha-list-item-button
                  href="/config/bluetooth/advertisement-monitor"
                >
                  <ha-svg-icon slot="start" .path=${mdiBroadcast}></ha-svg-icon>
                  <div slot="headline">
                    ${this._localize(
                      "ui.panel.config.bluetooth.advertisements_count",
                      { count: this._advertisementData.length }
                    )}
                  </div>
                  <ha-icon-next slot="end"></ha-icon-next>
                </ha-list-item-button>
              </ha-list-nav>
            </div>
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _renderTextSkeleton() {
    return html`<ha-fade-in .duration=${300} easing="ease-in">
      <ha-skeleton-text
        role="progressbar"
        aria-label=${this._localize("ui.common.loading")}
      ></ha-skeleton-text>
    </ha-fade-in>`;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter) var(--ha-space-4);
        }

        ha-card,
        ha-alert {
          display: block;
          margin: 0px auto var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
        }

        .content {
          margin-top: var(--ha-space-6);
        }

        .network-card {
          overflow: hidden;
        }

        .network-card .card-content {
          padding: 0;
        }

        .network-card .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: var(--ha-space-2);
        }

        .network-status div.heading {
          display: flex;
          align-items: center;
          column-gap: var(--ha-space-4);
        }

        .network-status div.heading .logo {
          height: 40px;
          width: 40px;
          margin-inline-start: auto;
          object-fit: contain;
        }

        .network-status div.heading .icon {
          position: relative;
          border-radius: var(--ha-border-radius-2xl);
          width: var(--ha-space-10);
          height: var(--ha-space-10);
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          --icon-color: var(--primary-color);
        }

        .network-status div.heading .status-icon {
          display: block;
          width: var(--ha-space-10);
          height: var(--ha-space-10);
          --ha-skeleton-border-radius: var(--ha-border-radius-2xl);
        }

        .network-status div.heading .icon.online {
          --icon-color: var(--success-color);
        }

        .network-status div.heading .icon.warning {
          --icon-color: var(--warning-color);
        }

        .network-status div.heading .icon.offline {
          --icon-color: var(--error-color);
        }

        .network-status div.heading .icon::before {
          display: block;
          content: "";
          position: absolute;
          inset: 0;
          background-color: var(--icon-color, var(--primary-color));
          opacity: 0.2;
        }

        .network-status div.heading .icon ha-svg-icon {
          color: var(--icon-color, var(--primary-color));
          width: var(--ha-space-6);
          height: var(--ha-space-6);
        }

        .network-status div.heading .details {
          font-size: var(--ha-font-size-xl);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          color: var(--primary-text-color);
        }

        .network-status small {
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          letter-spacing: 0.25px;
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "bluetooth-config-dashboard": BluetoothConfigDashboard;
  }
}
