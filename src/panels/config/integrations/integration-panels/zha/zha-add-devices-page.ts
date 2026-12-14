import type { Connection } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import "../../../../../components/ha-button";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-textarea";
import type { ZHADevice } from "../../../../../data/zha";
import { DEVICE_MESSAGE_TYPES, LOG_OUTPUT } from "../../../../../data/zha";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistant, Route } from "../../../../../types";
import { documentationUrl } from "../../../../../util/documentation-url";
import "./zha-device-pairing-status-card";

@customElement("zha-add-devices-page")
class ZHAAddDevicesPage extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public route?: Route;

  @state() private _error?: string;

  @state() private _discoveredDevices: Record<string, ZHADevice> = {};

  @state() private _formattedEvents = "";

  @state() private _active = false;

  @state() private _showHelp = false;

  @state() private _showLogs = false;

  private _deviceIdsAtOpen?: Set<string>;

  private _ieeeAddress?: string;

  private _addDevicesTimeoutHandle: any = undefined;

  private _subscribed?: Promise<() => Promise<void>>;

  private _wakeLock?: Promise<WakeLockSentinel>;

  private _connection?: Connection;

  // Set for the search in flight, so a pending subscription can tell it ended
  private _search?: object;

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.route && this.route.path && this.route.path !== "") {
      this._ieeeAddress = this.route.path.substring(1);
    } else {
      this._ieeeAddress = undefined;
    }
    this._subscribe();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
    this._error = undefined;
    this._discoveredDevices = {};
    this._deviceIdsAtOpen = undefined;
    this._formattedEvents = "";
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    // The device registry can load after hass, and the search waits for it.
    if (
      changedProps.has("hass") &&
      !this._active &&
      this.hass?.devices &&
      !changedProps.get("hass")?.devices
    ) {
      this._subscribe();
    }
  }

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        .hass=${this.hass}
        .narrow=${this.narrow}
        back-path="/config/zha/dashboard"
        .header=${this.hass.localize("ui.panel.config.zha.add_device")}
      >
        <ha-button
          appearance="plain"
          size="s"
          slot="toolbar-icon"
          @click=${this._toggleLogs}
          >${this._showLogs ? "Hide logs" : "Show logs"}</ha-button
        >
        <div class="searching">
          ${
            this._active
              ? html`
                  <h1>
                    ${this.hass!.localize(
                      "ui.panel.config.zha.add_device_page.spinner"
                    )}
                  </h1>
                  <ha-spinner aria-hidden="true"></ha-spinner>
                `
              : html`
                  <div>
                    <ha-button
                      appearance="plain"
                      @click=${this._subscribe}
                      class="search-button"
                    >
                      ${this.hass!.localize(
                        "ui.panel.config.zha.add_device_page.search_again"
                      )}
                    </ha-button>
                  </div>
                `
          }
        </div>
        ${this._error ? html` <div class="error">${this._error}</div> ` : ""}
        <div class="content">
          ${
            Object.keys(this._discoveredDevices).length < 1
              ? html`
                  <div class="discovery-text">
                    <h4>
                      ${this.hass.localize(
                        "ui.panel.config.zha.add_device_page.pairing_mode",
                        {
                          documentation_link: html`
                            <a
                              target="_blank"
                              rel="noopener noreferrer"
                              href=${documentationUrl(
                                this.hass,
                                "/integrations/zha#adding-devices"
                              )}
                              >${this.hass.localize(
                                "ui.panel.config.zha.add_device_page.pairing_mode_link"
                              )}</a
                            >
                          `,
                        }
                      )}
                    </h4>
                    <h4>
                      ${this.hass!.localize(
                        this._active
                          ? "ui.panel.config.zha.add_device_page.discovered_text"
                          : "ui.panel.config.zha.add_device_page.no_devices_found"
                      )}
                    </h4>
                  </div>
                `
              : html`
                  ${Object.values(this._discoveredDevices).map(
                    (device) => html`
                      <zha-device-pairing-status-card
                        class="card"
                        .hass=${this.hass}
                        .device=${device}
                        .isNewDevice=${this._deviceIdsAtOpen?.has(device.device_reg_id) === false}
                        .narrow=${this.narrow}
                        .showHelp=${this._showHelp}
                      ></zha-device-pairing-status-card>
                    `
                  )}
                `
          }
        </div>
        ${
          this._showLogs
            ? html`<ha-textarea
                readonly
                class="log"
                resize="auto"
                .value=${this._formattedEvents}
              >
              </ha-textarea>`
            : ""
        }
      </hass-subpage>
    `;
  }

  private _toggleLogs() {
    this._showLogs = !this._showLogs;
  }

  private _handleMessage(message: any): void {
    if (message.type === LOG_OUTPUT) {
      this._formattedEvents += message.log_entry.message + "\n";
    }
    if (message.type && DEVICE_MESSAGE_TYPES.includes(message.type)) {
      this._discoveredDevices[message.device_info.ieee] = message.device_info;
    }
  }

  // The backend ends the subscription when the connection drops, and it is not
  // sent again, so end the search here and show "Search again"
  private _connectionLost = () => {
    this._unsubscribe();
  };

  private _unsubscribe(): Promise<void> {
    this._active = false;
    this._search = undefined;
    this._connection?.removeEventListener("disconnected", this._connectionLost);
    this._connection = undefined;
    if (this._addDevicesTimeoutHandle) {
      clearTimeout(this._addDevicesTimeoutHandle);
    }
    let unsubscribed = Promise.resolve();
    if (this._subscribed) {
      unsubscribed = this._subscribed.then(
        (unsub) => unsub(),
        // A subscription that was cancelled or lost with the connection has
        // nothing to unsubscribe
        () => undefined
      );
      this._subscribed = undefined;
    }
    this._wakeLock?.then((wakeLock) => wakeLock.release());
    return unsubscribed;
  }

  private _subscribe(): void {
    // Devices registered before the search starts are re-pairs, whose entity
    // IDs the pairing card leaves alone.
    if (!this.hass?.devices) {
      return;
    }
    this._deviceIdsAtOpen ??= new Set(Object.keys(this.hass.devices));
    // "Try again" lands here with the previous subscription still open.
    // Only subscribe once it is closed, so the backend ends that debug logging
    // session before starting the next one
    const unsubscribed = this._unsubscribe();
    this._active = true;
    const search = {};
    this._search = search;
    const data: any = { type: "zha/devices/permit", duration: 254 };
    if (this._ieeeAddress) {
      data.ieee = this._ieeeAddress;
    }
    const connection = this.hass.connection;
    this._connection = connection;
    connection.addEventListener("disconnected", this._connectionLost);
    this._subscribed = unsubscribed
      // A failed unsubscribe leaves nothing to wait for
      .catch(() => undefined)
      .then(() =>
        // Each subscription opens the network for joining and turns on ZHA
        // debug logging, so don't send it again after a reconnect
        connection.subscribeMessage(
          (message) => this._handleMessage(message),
          data,
          {
            resubscribe: false,
            // While offline, subscribeMessage waits for the connection. Don't
            // open the network if this search ended in the meantime
            preCheck: () => this._search === search,
          }
        )
      );
    this._addDevicesTimeoutHandle = setTimeout(
      // End the subscription with the search, so debug logging ends too
      () => this._unsubscribe(),
      254000
    );
    if ("wakeLock" in navigator) {
      this._wakeLock = navigator.wakeLock.request();
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .discovery-text {
          width: 100%;
          padding: 16px;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }
        .content {
          display: flex;
          flex-wrap: wrap;
          padding: 4px;
          justify-content: center;
        }
        .error {
          color: var(--error-color);
        }
        ha-spinner {
          margin: 20px;
        }
        .searching {
          margin-top: 20px;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }
        .card {
          margin: 8px;
        }
        .log {
          padding: 16px;
        }
        .toggle-help-icon {
          position: absolute;
          margin-top: 16px;
          margin-right: 16px;
          margin-inline-end: 16px;
          margin-inline-start: initial;
          top: -6px;
          right: 0;
          inset-inline-end: 0;
          inset-inline-start: initial;
          color: var(--primary-color);
        }
        .search-button {
          margin-top: 16px;
          margin-left: 16px;
          margin-inline-start: 16px;
          margin-inline-end: initial;
        }
        .help-text {
          color: grey;
          padding-left: 16px;
          padding-inline-start: 16px;
          padding-inline-end: initial;
        }
        ha-textarea {
          width: 100%;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zha-add-devices-page": ZHAAddDevicesPage;
  }
}
