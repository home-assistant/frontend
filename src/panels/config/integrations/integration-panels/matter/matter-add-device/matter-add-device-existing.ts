import { mdiHomeAutomation } from "@mdi/js";
import { LitElement, css, html } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import "../../../../../../components/ha-icon-next";
import "../../../../../../components/item/ha-list-item-button";
import "../../../../../../components/list/ha-list-base";
import {
  brandsAccessTokenContext,
  configContext,
  uiContext,
} from "../../../../../../data/context";
import { brandsUrl } from "../../../../../../util/brands-url";
import type { MatterAddDeviceStep } from "../dialog-matter-add-device";
import { sharedStyles } from "./matter-add-device-shared-styles";

@customElement("matter-add-device-existing")
class MatterAddDeviceExisting extends LitElement {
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

  render() {
    return html`
      <div class="content">
        <p>
          ${this._localize(`ui.dialogs.matter-add-device.existing.question`)}
        </p>
      </div>

      <ha-list-base>
        <ha-list-item-button .step=${"google_home"} @click=${this._onItemClick}>
          <img
            src="/static/images/logo_google_home.png"
            alt=""
            class="logo"
            slot="start"
          />
          <span slot="headline">
            ${this._localize(
              `ui.dialogs.matter-add-device.existing.answer_google_home`
            )}
          </span>
          <ha-icon-next slot="end"></ha-icon-next>
        </ha-list-item-button>
        <ha-list-item-button .step=${"apple_home"} @click=${this._onItemClick}>
          <img
            src="/static/images/logo_apple_home.png"
            alt=""
            class="logo"
            slot="start"
          />
          <span slot="headline">
            ${this._localize(
              `ui.dialogs.matter-add-device.existing.answer_apple_home`
            )}
          </span>
          <ha-icon-next slot="end"></ha-icon-next>
        </ha-list-item-button>
        <ha-list-item-button .step=${"alexa"} @click=${this._onItemClick}>
          <img
            src=${brandsUrl(
              {
                domain: "alexa",
                type: "icon",
                darkOptimized: this._darkMode,
              },
              this._hassUrl
            )}
            crossorigin="anonymous"
            referrerpolicy="no-referrer"
            alt=""
            class="logo"
            slot="start"
          />
          <span slot="headline">
            ${this._localize(
              `ui.dialogs.matter-add-device.existing.answer_alexa`
            )}
          </span>
          <ha-icon-next slot="end"></ha-icon-next>
        </ha-list-item-button>
        <ha-list-item-button .step=${"generic"} @click=${this._onItemClick}>
          <ha-svg-icon
            class="logo-icon"
            slot="start"
            .path=${mdiHomeAutomation}
          ></ha-svg-icon>
          <span slot="headline">
            ${this._localize(
              `ui.dialogs.matter-add-device.existing.answer_generic`
            )}
          </span>
          <ha-icon-next slot="end"></ha-icon-next>
        </ha-list-item-button>
      </ha-list-base>
    `;
  }

  private _onItemClick(ev) {
    const item = ev.currentTarget as any;
    const step = item.step as MatterAddDeviceStep;
    fireEvent(this, "step-selected", { step });
  }

  static styles = [
    sharedStyles,
    css`
      .logo {
        width: 48px;
        height: 48px;
        border-radius: var(--ha-border-radius-lg);
        border: 1px solid var(--divider-color);
        padding: 10px;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        justify-content: center;
        object-fit: contain;
      }
      /* 36px icon + padding + border = the 48px logo box */
      .logo-icon {
        --mdc-icon-size: 36px;
        padding: 5px;
        border-radius: var(--ha-border-radius-lg);
        border: 1px solid var(--divider-color);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "matter-add-device-existing": MatterAddDeviceExisting;
  }
}
