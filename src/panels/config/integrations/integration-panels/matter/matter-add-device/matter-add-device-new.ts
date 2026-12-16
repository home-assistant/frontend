import type { ContextType } from "@lit/context";
import { LitElement, css, html } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import "../../../../../../components/ha-spinner";
import { apiContext, configContext } from "../../../../../../data/context";
import {
  canCommissionMatterExternal,
  startExternalCommissioning,
} from "../../../../../../data/matter";
import { sharedStyles } from "./matter-add-device-shared-styles";

@customElement("matter-add-device-new")
class MatterAddDeviceNew extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected firstUpdated(): void {
    const external = this._hassConfig.auth.external;
    if (!canCommissionMatterExternal(external)) {
      return;
    }
    startExternalCommissioning(
      this._api.callWS,
      this._hassConfig.config,
      external!
    );
  }

  render() {
    if (canCommissionMatterExternal(this._hassConfig.auth.external)) {
      return html`
        <div class="content">
          <ha-spinner size="medium"></ha-spinner>
        </div>
      `;
    }

    return html`
      <div class="content">
        <p>${this._localize("ui.dialogs.matter-add-device.new.note")}</p>
        <p>
          ${this._localize("ui.dialogs.matter-add-device.new.download_app")}
        </p>
        <div class="app-qr">
          <a
            target="_blank"
            rel="noreferrer noopener"
            href="https://apps.apple.com/app/home-assistant/id1099568401?mt=8"
          >
            <img
              loading="lazy"
              src="/static/images/appstore.svg"
              alt=${this._localize("ui.dialogs.matter-add-device.new.appstore")}
              class="icon"
            />
            <img
              loading="lazy"
              src="/static/images/qr-appstore.svg"
              alt=${this._localize("ui.dialogs.matter-add-device.new.appstore")}
            />
          </a>
          <a
            target="_blank"
            rel="noreferrer noopener"
            href="https://play.google.com/store/apps/details?id=io.homeassistant.companion.android"
          >
            <img
              loading="lazy"
              src="/static/images/playstore.svg"
              alt=${this._localize(
                "ui.dialogs.matter-add-device.new.playstore"
              )}
              class="icon"
            />
            <img
              loading="lazy"
              src="/static/images/qr-playstore.svg"
              alt=${this._localize(
                "ui.dialogs.matter-add-device.new.playstore"
              )}
            />
          </a>
        </div>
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
      .app-qr {
        margin: 24px auto 0 auto;
        display: flex;
        justify-content: space-between;
        padding: 0 24px;
        box-sizing: border-box;
        gap: var(--ha-space-4);
        width: 100%;
        max-width: 400px;
      }
      .app-qr a,
      .app-qr img {
        flex: 1;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "matter-add-device-new": MatterAddDeviceNew;
  }
}
