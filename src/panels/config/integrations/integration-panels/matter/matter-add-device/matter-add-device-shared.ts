import type { ContextType } from "@lit/context";
import { LitElement, css, html, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import "../../../../../../components/ha-alert";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  uiContext,
} from "../../../../../../data/context";
import { fetchMatterVendorName } from "../../../../../../data/matter";
import { brandsUrl } from "../../../../../../util/brands-url";
import { sharedStyles } from "./matter-add-device-shared-styles";

@customElement("matter-add-device-shared")
class MatterAddDeviceShared extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ auth }) => auth.data.hassUrl,
  })
  private _hassUrl!: string;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public proposedName?: string;

  @property({ attribute: false }) public vendorId?: number;

  @property({ type: Boolean }) public expired = false;

  @state() private _vendorName?: string;

  protected willUpdate(changedProps: PropertyValues<this>) {
    if (changedProps.has("vendorId")) {
      this._fetchVendorName();
    }
  }

  private async _fetchVendorName() {
    const vendorId = this.vendorId;
    this._vendorName = undefined;
    if (vendorId === undefined) {
      return;
    }
    let vendorName: string | null;
    try {
      vendorName = await fetchMatterVendorName(this._api.callWS, vendorId);
    } catch (_err) {
      // Only extra information, and older Core versions do not provide it
      return;
    }
    if (vendorId === this.vendorId) {
      this._vendorName = vendorName ?? undefined;
    }
  }

  private _renderReady() {
    const name = this.proposedName;
    if (!this._vendorName) {
      return name
        ? this._localize("ui.dialogs.matter-add-device.shared.ready_name", {
            name,
          })
        : this._localize("ui.dialogs.matter-add-device.shared.ready");
    }
    const vendor = html`<b>${this._vendorName}</b>`;
    return name
      ? this._localize(
          "ui.dialogs.matter-add-device.shared.ready_name_vendor",
          { name, vendor }
        )
      : this._localize("ui.dialogs.matter-add-device.shared.ready_vendor", {
          vendor,
        });
  }

  render() {
    return html`
      <div class="content">
        <img
          alt=""
          src=${brandsUrl(
            {
              domain: "matter",
              type: "icon",
              darkOptimized: this._darkMode,
            },
            this._hassUrl
          )}
          crossorigin="anonymous"
          referrerpolicy="no-referrer"
        />
        ${
          this.expired
            ? html`<ha-alert alert-type="error">
                ${this._localize("ui.dialogs.matter-add-device.shared.expired")}
              </ha-alert>`
            : html`<p class="ready">${this._renderReady()}</p>
                <p class="secondary">
                  ${this._localize("ui.dialogs.matter-add-device.shared.note")}
                </p>`
        }
      </div>
    `;
  }

  static styles = [
    sharedStyles,
    css`
      .content {
        display: flex;
        align-items: center;
        flex-direction: column;
        text-align: center;
      }
      img {
        width: 80px;
        height: 80px;
        margin-bottom: var(--ha-space-6);
      }
      .ready {
        font-size: var(--ha-font-size-l);
      }
      .secondary {
        color: var(--secondary-text-color);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "matter-add-device-shared": MatterAddDeviceShared;
  }
}
