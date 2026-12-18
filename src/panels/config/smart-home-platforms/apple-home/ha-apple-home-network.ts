import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/input/ha-input-multi";
import {
  apiContext,
  internationalizationContext,
} from "../../../../data/context";
import type { HomeKitOverview } from "../../../../data/homekit";
import { updateHomeKitEntry } from "../../../../data/homekit";
import "../../../../layouts/hass-loading-screen";
import "../../../../layouts/hass-subpage";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { PreventUnsavedMixin } from "../../../../mixins/prevent-unsaved-mixin";
import { haStyle } from "../../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
} from "../../../../types";
import {
  APPLE_HOME_PATH,
  appleHomeErrorMessage,
  confirmDiscardChanges,
  leavePage,
  leaveWhenGone,
} from "./apple-home-helpers";
import { appleHomePageStyles } from "./apple-home-styles";

interface NetworkData {
  port: number | string;
  ip_address: string;
  advertise_ip: string[];
}

interface NetworkValues {
  port: number;
  ip_address: string | null;
  advertise_ip: string[];
}

/** Port and addresses of a bridge or accessory, for example a bridge per VLAN. */
@customElement("ha-apple-home-network")
class HaAppleHomeNetwork extends PreventUnsavedMixin(
  DirtyStateProviderMixin<NetworkValues>()(LitElement)
) {
  @property({ attribute: false }) public overview?: HomeKitOverview;

  @property({ attribute: false }) public itemId = "";

  @property({ type: Boolean }) public narrow = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _data?: NetworkData;

  @state() private _error?: string;

  @state() private _saving = false;

  private get _bridge() {
    return this.overview?.bridges.find((b) => b.entry_id === this.itemId);
  }

  private get _entry() {
    return (
      this._bridge ??
      this.overview?.accessories.find((a) => a.entry_id === this.itemId)
    );
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    if (changedProps.has("itemId")) {
      this._data = undefined;
    }
    const entry = this._entry;
    if (!this._data && entry) {
      this._data = {
        port: entry.port,
        ip_address: entry.ip_address ?? "",
        advertise_ip: entry.advertise_ip,
      };
      this._initDirtyTracking({ type: "deep" }, this._values(this._data));
    }
    super.willUpdate(changedProps);
  }

  private get _backPath() {
    return `${APPLE_HOME_PATH}/${this._bridge ? "bridge" : "accessory"}/${this.itemId}`;
  }

  private _back = () =>
    leavePage(this, this._i18n.localize, this.isDirtyState, this._backPath);

  private _values(data: NetworkData): NetworkValues {
    return {
      port: Number(data.port),
      ip_address: data.ip_address || null,
      advertise_ip: data.advertise_ip.filter(Boolean),
    };
  }

  protected async promptDiscardChanges(): Promise<boolean> {
    return confirmDiscardChanges(this, this._i18n.localize, false);
  }

  private _leaving?: ReturnType<typeof setTimeout>;

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (this.overview && !this._entry && !this._leaving) {
      this._leaving = leaveWhenGone(this, () => {
        this._leaving = undefined;
        return Boolean(this.overview) && !this._entry;
      });
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._leaving);
    this._leaving = undefined;
  }

  protected render() {
    const entry = this._entry;
    if (!entry || !this._data) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }
    const localize = this._i18n.localize;
    return html`
      <hass-subpage
        back-path=${this._backPath}
        .backCallback=${this._back}
        .header=${localize("ui.panel.config.apple_home.settings.network")}
        .narrow=${this.narrow}
      >
        <div class="content">
          <ha-card>
            <div class="card-content">
              ${
                this._error
                  ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
                  : nothing
              }
              <p class="secondary">
                ${localize("ui.panel.config.apple_home.network.description")}
              </p>
              <div class="fields">
                <ha-input
                  type="number"
                  required
                  .label=${localize("ui.panel.config.apple_home.network.port")}
                  .hint=${localize("ui.panel.config.apple_home.network.port_helper")}
                  .value=${String(this._data.port)}
                  .field=${"port"}
                  @input=${this._inputChanged}
                ></ha-input>
                <ha-input
                  .label=${localize(
                    "ui.panel.config.apple_home.network.ip_address"
                  )}
                  .hint=${localize(
                    "ui.panel.config.apple_home.network.ip_address_helper"
                  )}
                  .value=${this._data.ip_address}
                  .field=${"ip_address"}
                  @input=${this._inputChanged}
                ></ha-input>
                <div>
                  <p class="field-title">
                    ${localize("ui.panel.config.apple_home.network.advertise_ip")}
                  </p>
                  <p class="secondary field-text">
                    ${localize(
                      "ui.panel.config.apple_home.network.advertise_ip_helper"
                    )}
                  </p>
                  <ha-input-multi
                    .value=${this._data.advertise_ip}
                    .label=${localize(
                      "ui.panel.config.apple_home.network.advertise_ip_item"
                    )}
                    .addLabel=${localize(
                      "ui.panel.config.apple_home.network.advertise_ip_add"
                    )}
                    @value-changed=${this._advertiseChanged}
                  ></ha-input-multi>
                </div>
              </div>
            </div>
            <div class="card-actions">
              <ha-button
                .loading=${this._saving}
                .disabled=${!this.isDirtyState}
                @click=${this._save}
              >
                ${localize("ui.common.save")}
              </ha-button>
            </div>
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _inputChanged(ev) {
    this._setData({
      ...this._data!,
      [ev.currentTarget.field]: ev.currentTarget.value,
    });
  }

  private _advertiseChanged(ev) {
    this._setData({ ...this._data!, advertise_ip: ev.detail.value });
  }

  private _setData(data: NetworkData) {
    this._data = data;
    this._updateDirtyState(this._values(data));
  }

  private async _save() {
    this._saving = true;
    this._error = undefined;
    const data = this._data!;
    try {
      await updateHomeKitEntry(this._api, this.itemId, this._values(data));
      this._markDirtyStateClean();
    } catch (err: any) {
      this._error = appleHomeErrorMessage(this._i18n.localize, err);
    } finally {
      this._saving = false;
    }
  }

  static styles = [
    haStyle,
    appleHomePageStyles,
    css`
      p.secondary {
        margin: 0 0 var(--ha-space-4);
      }
      .fields {
        display: flex;
        flex-direction: column;
        gap: var(--ha-space-4);
      }
      .field-title {
        margin: 0;
      }
      p.field-text {
        margin: var(--ha-space-1) 0 var(--ha-space-2);
        font-size: var(--ha-font-size-s);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-apple-home-network": HaAppleHomeNetwork;
  }
}
