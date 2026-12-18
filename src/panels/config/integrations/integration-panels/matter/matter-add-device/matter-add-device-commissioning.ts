import { LitElement, css, html } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import { sharedStyles } from "./matter-add-device-shared-styles";
import "../../../../../../components/ha-spinner";

@customElement("matter-add-device-commissioning")
class MatterAddDeviceCommissioning extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  render() {
    return html`
      <div class="content">
        <ha-spinner size="medium"></ha-spinner>
        <p>
          ${this._localize("ui.dialogs.matter-add-device.commissioning.note")}
        </p>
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
      ha-spinner {
        margin-bottom: 24px;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "matter-add-device-commissioning": MatterAddDeviceCommissioning;
  }
}
