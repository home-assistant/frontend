import type { ContextType } from "@lit/context";
import { mdiCheckCircle } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import "../../../../components/ha-svg-icon";
import { internationalizationContext } from "../../../../data/context";
import type { HomeKitAccessory, HomeKitBridge } from "../../../../data/homekit";

/** The pairing state of a bridge or accessory, with its code until paired. */
@customElement("ha-apple-home-pairing")
export class HaAppleHomePairing extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @property({ attribute: false }) public entry!:
    HomeKitBridge | HomeKitAccessory;

  protected render() {
    const localize = this._i18n.localize;
    const entry = this.entry;
    if (entry.disabled || entry.status === "paused") {
      return html`<p class="status">
        ${localize("ui.panel.config.apple_home.pairing.paused")}
      </p>`;
    }
    // Its pairing is only known while it runs
    if (entry.status === "stopped") {
      return html`<p class="status">
        ${localize("ui.panel.config.apple_home.pairing.not_running")}
      </p>`;
    }
    if (entry.paired) {
      return html`<p class="status paired">
        <ha-svg-icon .path=${mdiCheckCircle}></ha-svg-icon>
        ${localize("ui.panel.config.apple_home.pairing.paired")}
      </p>`;
    }
    if (!entry.setup_code) {
      return html`<p class="status">
        ${localize("ui.panel.config.apple_home.pairing.starting")}
      </p>`;
    }
    return html`
      <div class="pairing">
        ${
          entry.pairing_qr_url
            ? html`<img
                class="qr"
                src=${entry.pairing_qr_url}
                alt=${localize("ui.panel.config.apple_home.pairing.qr_alt")}
              />`
            : nothing
        }
        <div>
          <p>${localize("ui.panel.config.apple_home.pairing.instructions")}</p>
          <p class="code">${entry.setup_code}</p>
        </div>
      </div>
    `;
  }

  static styles = css`
    .status {
      display: flex;
      align-items: center;
      gap: var(--ha-space-2);
      margin: 0;
      color: var(--secondary-text-color);
    }
    .paired ha-svg-icon {
      color: var(--success-color);
    }
    .pairing {
      display: flex;
      align-items: center;
      gap: var(--ha-space-4);
      flex-wrap: wrap;
    }
    .pairing p {
      margin: 0 0 var(--ha-space-2);
    }
    .qr {
      width: 128px;
      height: 128px;
      background-color: #fff;
      border-radius: var(--ha-border-radius-md);
    }
    .code {
      font-family: var(--ha-font-family-code);
      font-size: var(--ha-font-size-2xl);
      letter-spacing: 0.1em;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-apple-home-pairing": HaAppleHomePairing;
  }
}
