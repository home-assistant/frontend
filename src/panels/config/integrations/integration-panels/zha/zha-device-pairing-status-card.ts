import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-card";
import type { ZHADevice } from "../../../../../data/zha";
import {
  CONFIGURED,
  INCOMPLETE_PAIRING_STATUSES,
  INITIALIZED,
  INTERVIEW_COMPLETE,
} from "../../../../../data/zha";
import { haStyle } from "../../../../../resources/styles";
import { formatAsPaddedHex } from "./functions";
import "./zha-device-card";

@customElement("zha-device-pairing-status-card")
class ZHADevicePairingStatusCard extends LitElement {
  @property({ attribute: false }) public device?: ZHADevice;

  @property({ attribute: false }) public isNewDevice = false;

  @property({ type: Boolean }) public narrow = false;

  @state() private _showHelp = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  protected render() {
    if (!this.device) {
      return nothing;
    }

    return html`
      <ha-card
        outlined
        class="discovered ${classMap({
          initialized: this.device.pairing_status === INITIALIZED,
        })}"
        ><div class="header">
          <h4>
            ${this._localize(
              `ui.panel.config.zha.device_pairing_card.${this.device.pairing_status}`
            )}
          </h4>
          <h1>
            ${this._localize(
              `ui.panel.config.zha.device_pairing_card.${this.device.pairing_status}_status_text`
            )}
          </h1>
        </div>
        <div class="card-content">
          ${
            [INTERVIEW_COMPLETE, CONFIGURED].includes(
              this.device.pairing_status!
            )
              ? html`
                  <div class="model">${this.device.model}</div>
                  <div class="manuf">
                    ${this._localize("ui.dialogs.zha_device_info.manuf", {
                      manufacturer: this.device.manufacturer,
                    })}
                  </div>
                `
              : nothing
          }
          <div class="info">
            ${
              INCOMPLETE_PAIRING_STATUSES.includes(this.device.pairing_status!)
                ? html`
                    <div class="text">IEEE: ${this.device.ieee}</div>
                    <div class="text">
                      NWK: ${formatAsPaddedHex(this.device.nwk)}
                    </div>
                  `
                : nothing
            }
          </div>
          ${
            this.device.pairing_status === INITIALIZED
              ? html`
                  <zha-device-card
                    class="card"
                    .device=${this.device}
                    .isNewDevice=${this.isNewDevice}
                    .narrow=${this.narrow}
                    .showHelp=${this._showHelp}
                  ></zha-device-card>
                `
              : nothing
          }
        </div>
      </ha-card>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .discovered {
          --ha-card-border-color: var(--primary-color);
        }
        .discovered.initialized {
          --ha-card-border-color: var(--success-color);
        }
        .discovered .header {
          background: var(--primary-color);
          color: var(--text-primary-color);
          padding: 8px;
          text-align: center;
          margin-bottom: 20px;
          /* Padding is subtracted for nested elements with border radiuses */
          border-top-left-radius: calc(
            var(--ha-card-border-radius, var(--ha-border-radius-lg)) - 2px
          );
          border-top-right-radius: calc(
            var(--ha-card-border-radius, var(--ha-border-radius-lg)) - 2px
          );
        }
        .discovered.initialized .header {
          background: var(--success-color);
        }
        h1 {
          margin: 0;
        }
        h4 {
          margin: 0;
        }
        .text,
        .manuf,
        .model {
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zha-device-pairing-status-card": ZHADevicePairingStatusCard;
  }
}
