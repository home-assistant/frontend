import type { ContextType } from "@lit/context";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { navigate } from "../../../../../common/navigate";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-card";
import "../../../../../components/item/ha-row-item";
import {
  apiContext,
  configContext,
  connectionContext,
  devicesContext,
} from "../../../../../data/context";
import type { MatterCommissionResult } from "../../../../../data/matter";
import {
  acceptSharedMatterDevice,
  canCommissionMatterExternal,
  commissionMatterDevice,
  matterSetThread,
  matterSetWifi,
  redirectOnNewMatterDevice,
  startExternalCommissioning,
} from "../../../../../data/matter";
import { showPromptDialog } from "../../../../../dialogs/generic/show-dialog-box";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { Route } from "../../../../../types";

@customElement("matter-options-page")
class MatterOptionsPage extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @state() private _error?: string;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices?: ContextType<typeof devicesContext>;

  private _unsub?: UnsubscribeFunc;

  private _commissionedDeviceId?: string;

  // The page is cached, so it can be shown again while a request is pending.
  private _visits = 0;

  disconnectedCallback() {
    super.disconnectedCallback();
    this._stopRedirect();
    this._commissionedDeviceId = undefined;
    this._visits++;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_devices")) {
      this._navigateToCommissioned();
    }
  }

  protected render() {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._localize("ui.panel.config.matter.panel.options_title")}
        back-path="/config/matter/dashboard"
      >
        <div class="container">
          <ha-card>
            ${
              this._error
                ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
                : nothing
            }
            ${
              canCommissionMatterExternal(this._hassConfig.auth.external)
                ? html`<ha-row-item wrap-headline wrap-supporting-text>
                    <span slot="headline">
                      ${this._localize(
                        "ui.panel.config.matter.panel.mobile_app_commisioning"
                      )}
                    </span>
                    <span slot="supporting-text">
                      ${this._localize(
                        "ui.panel.config.matter.panel.mobile_app_commisioning_description"
                      )}
                    </span>
                    <ha-button
                      appearance="plain"
                      slot="end"
                      size="s"
                      @click=${this._startMobileCommissioning}
                    >
                      ${this._localize(
                        "ui.panel.config.matter.panel.mobile_app_commisioning_action"
                      )}
                    </ha-button>
                  </ha-row-item>`
                : nothing
            }
            <ha-row-item wrap-headline wrap-supporting-text>
              <span slot="headline">
                ${this._localize(
                  "ui.panel.config.matter.panel.commission_device"
                )}
              </span>
              <span slot="supporting-text">
                ${this._localize(
                  "ui.panel.config.matter.panel.commission_device_description"
                )}
              </span>
              <ha-button
                appearance="plain"
                slot="end"
                size="s"
                @click=${this._commission}
              >
                ${this._localize(
                  "ui.panel.config.matter.panel.commission_device_action"
                )}
              </ha-button>
            </ha-row-item>
            <ha-row-item wrap-headline wrap-supporting-text>
              <span slot="headline">
                ${this._localize(
                  "ui.panel.config.matter.panel.add_shared_device"
                )}
              </span>
              <span slot="supporting-text">
                ${this._localize(
                  "ui.panel.config.matter.panel.add_shared_device_description"
                )}
              </span>
              <ha-button
                appearance="plain"
                slot="end"
                size="s"
                @click=${this._acceptSharedDevice}
              >
                ${this._localize(
                  "ui.panel.config.matter.panel.add_shared_device_action"
                )}
              </ha-button>
            </ha-row-item>
            <ha-row-item wrap-headline wrap-supporting-text>
              <span slot="headline">
                ${this._localize(
                  "ui.panel.config.matter.panel.set_wifi_credentials"
                )}
              </span>
              <span slot="supporting-text">
                ${this._localize(
                  "ui.panel.config.matter.panel.set_wifi_credentials_description"
                )}
              </span>
              <ha-button
                appearance="plain"
                slot="end"
                size="s"
                @click=${this._setWifi}
              >
                ${this._localize(
                  "ui.panel.config.matter.panel.set_wifi_credentials_action"
                )}
              </ha-button>
            </ha-row-item>
            <ha-row-item wrap-headline wrap-supporting-text>
              <span slot="headline">
                ${this._localize(
                  "ui.panel.config.matter.panel.set_thread_credentials"
                )}
              </span>
              <span slot="supporting-text">
                ${this._localize(
                  "ui.panel.config.matter.panel.set_thread_credentials_description"
                )}
              </span>
              <ha-button
                appearance="plain"
                slot="end"
                size="s"
                @click=${this._setThread}
              >
                ${this._localize(
                  "ui.panel.config.matter.panel.set_thread_credentials_action"
                )}
              </ha-button>
            </ha-row-item>
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _redirectOnNewMatterDevice() {
    if (this._unsub) {
      return;
    }
    this._unsub = redirectOnNewMatterDevice(this._connection.connection, () => {
      this._unsub = undefined;
    });
  }

  private _stopRedirect() {
    this._unsub?.();
    this._unsub = undefined;
  }

  private _startMobileCommissioning() {
    this._redirectOnNewMatterDevice();
    startExternalCommissioning(
      this._api.callWS,
      this._hassConfig.config,
      this._hassConfig.auth.external!
    );
  }

  private async _commission(): Promise<void> {
    const code = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.matter.panel.prompts.commission_device.title"
      ),
      inputLabel: this._localize(
        "ui.panel.config.matter.panel.prompts.commission_device.input_label"
      ),
      inputType: "string",
      confirmText: this._localize(
        "ui.panel.config.matter.panel.prompts.commission_device.confirm"
      ),
    });
    if (!code) {
      return;
    }
    await this._commissionAndRedirect(() =>
      commissionMatterDevice(this._api.callWS, code, false)
    );
  }

  private async _commissionAndRedirect(
    commission: () => Promise<MatterCommissionResult | null>
  ): Promise<void> {
    this._error = undefined;
    // Core reports the device it added, a watch left by the app's flow would
    // redirect to whichever device shows up first.
    this._stopRedirect();
    const visit = this._visits;
    let result: MatterCommissionResult | null;
    try {
      result = await commission();
    } catch (err: any) {
      if (visit === this._visits) {
        this._error = err.message;
      }
      return;
    }
    if (visit !== this._visits) {
      return;
    }
    if (!result?.device_id) {
      // Core found no device for the node, so there is none to open.
      navigate("/config/devices/dashboard?historyBack=1&domain=matter");
      return;
    }
    this._commissionedDeviceId = result.device_id;
    this._navigateToCommissioned();
  }

  // The device page shows an error for a device that is not loaded yet.
  private _navigateToCommissioned(): void {
    const deviceId = this._commissionedDeviceId;
    if (!deviceId || !this._devices?.[deviceId]) {
      return;
    }
    this._commissionedDeviceId = undefined;
    navigate(`/config/devices/device/${deviceId}`);
  }

  private async _acceptSharedDevice(): Promise<void> {
    const code = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.matter.panel.prompts.add_shared_device.title"
      ),
      inputLabel: this._localize(
        "ui.panel.config.matter.panel.prompts.add_shared_device.input_label"
      ),
      inputType: "number",
      confirmText: this._localize(
        "ui.panel.config.matter.panel.prompts.add_shared_device.confirm"
      ),
    });
    if (!code) {
      return;
    }
    await this._commissionAndRedirect(() =>
      acceptSharedMatterDevice(this._api.callWS, Number(code))
    );
  }

  private async _setWifi(): Promise<void> {
    this._error = undefined;
    const networkName = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.matter.panel.prompts.network_name.title"
      ),
      inputLabel: this._localize(
        "ui.panel.config.matter.panel.prompts.network_name.input_label"
      ),
      inputType: "string",
      confirmText: this._localize(
        "ui.panel.config.matter.panel.prompts.network_name.confirm"
      ),
    });
    if (!networkName) {
      return;
    }
    const psk = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.matter.panel.prompts.passcode.title"
      ),
      inputLabel: this._localize(
        "ui.panel.config.matter.panel.prompts.passcode.input_label"
      ),
      inputType: "password",
      confirmText: this._localize(
        "ui.panel.config.matter.panel.prompts.passcode.confirm"
      ),
    });
    if (!psk) {
      return;
    }
    try {
      await matterSetWifi(this._api.callWS, networkName, psk);
    } catch (err: any) {
      this._error = err.message;
    }
  }

  private async _setThread(): Promise<void> {
    const code = await showPromptDialog(this, {
      title: this._localize(
        "ui.panel.config.matter.panel.prompts.set_thread.title"
      ),
      inputLabel: this._localize(
        "ui.panel.config.matter.panel.prompts.set_thread.input_label"
      ),
      inputType: "string",
      confirmText: this._localize(
        "ui.panel.config.matter.panel.prompts.set_thread.confirm"
      ),
    });
    if (!code) {
      return;
    }
    this._error = undefined;
    try {
      await matterSetThread(this._api.callWS, code);
    } catch (err: any) {
      this._error = err.message;
    }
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
    "matter-options-page": MatterOptionsPage;
  }
}
