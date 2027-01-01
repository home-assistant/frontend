import { LitElement, html } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import "../../../../../../components/ha-icon-next";
import "../../../../../../components/input/ha-input";
import { sharedStyles } from "./matter-add-device-shared-styles";

@customElement("matter-add-device-generic")
class MatterAddDeviceGeneric extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _code = "";

  render() {
    return html`
      <div class="content">
        <p>
          ${this._localize(
            "ui.dialogs.matter-add-device.generic.code_instructions"
          )}
        </p>
        <ha-input
          label=${this._localize(
            "ui.dialogs.matter-add-device.generic.setup_code"
          )}
          .value=${this._code}
          @input=${this._onCodeChanged}
        ></ha-input>
      </div>
    `;
  }

  private _onCodeChanged(ev: InputEvent) {
    const value = (ev.target as HTMLInputElement).value;
    this._code = value;
    fireEvent(this, "pairing-code-changed", { code: value });
  }

  static styles = [sharedStyles];
}

declare global {
  interface HTMLElementTagNameMap {
    "matter-add-device-generic": MatterAddDeviceGeneric;
  }
}
