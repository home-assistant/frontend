import "@home-assistant/webawesome/dist/components/animation/animation";
import { mdiCheckCircleOutline } from "@mdi/js";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";

import "../../../../../../components/ha-alert";
import "../../../../../../components/ha-svg-icon";

@customElement("zwave-js-add-node-added-insecure")
export class ZWaveJsAddNodeFinished extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: "device-name" }) public deviceName?: string;

  @property() public reason?;

  render() {
    return html`
      <wa-animation name="zoomIn" .iterations=${1} play>
        <ha-svg-icon .path=${mdiCheckCircleOutline}></ha-svg-icon>
      </wa-animation>
      <ha-alert alert-type="warning">
        ${
          this.reason
            ? this._localize(
                `ui.panel.config.zwave_js.add_node.added_insecure.low_security_reason.${this.reason}`
              )
            : ""
        }
        ${this._localize(
          "ui.panel.config.zwave_js.add_node.added_insecure.added_insecurely_text",
          {
            deviceName: html`<b>${this.deviceName}</b>`,
          }
        )}
        <p>
          ${this._localize(
            `ui.panel.config.zwave_js.add_node.added_insecure.try_again_text`
          )}
        </p>
      </ha-alert>
    `;
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    ha-svg-icon {
      --mdc-icon-size: 96px;
      color: var(--warning-color);
    }
    ha-alert {
      margin-top: 16px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave-js-add-node-added-insecure": ZWaveJsAddNodeFinished;
  }
}
