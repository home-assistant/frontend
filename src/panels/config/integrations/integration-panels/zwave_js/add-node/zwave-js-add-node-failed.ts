import { customElement, property, state } from "lit/decorators";
import { css, html, LitElement, nothing } from "lit";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import type { ZWaveJSAddNodeDevice } from "./data";

import "../../../../../../components/ha-alert";
import "../../../../../../components/ha-button";

@customElement("zwave-js-add-node-failed")
export class ZWaveJsAddNodeFailed extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property() public error?: string;

  @property({ attribute: false }) public device?: ZWaveJSAddNodeDevice;

  render() {
    return html`
      <ha-alert
        alert-type="error"
        .title=${this._localize(
          "ui.panel.config.zwave_js.add_node.inclusion_failed"
        )}
      >
        ${
          this.error ||
          this._localize("ui.panel.config.zwave_js.add_node.check_logs")
        }
      </ha-alert>
      ${
        this.error
          ? html`<div class="note">
              ${this._localize("ui.panel.config.zwave_js.add_node.check_logs")}
            </div>`
          : nothing
      }
      ${
        this.device?.id
          ? html`<ha-button href=${`/config/devices/device/${this.device.id}`}>
              ${this._localize("ui.panel.config.zwave_js.add_node.view_device")}
            </ha-button>`
          : nothing
      }
    `;
  }

  static styles = css`
    :host {
      display: block;
      padding: 16px;
    }
    div.note {
      text-align: center;
      margin-top: 16px;
      font-size: var(--ha-font-size-s);
      color: var(--secondary-text-color);
    }
    ha-button {
      margin-top: 32px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave-js-add-node-failed": ZWaveJsAddNodeFailed;
  }
}
