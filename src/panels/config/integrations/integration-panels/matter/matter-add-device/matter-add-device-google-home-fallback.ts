import { LitElement, html } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import "../../../../../../components/ha-icon-next";
import "../../../../../../components/input/ha-input";
import { sharedStyles } from "./matter-add-device-shared-styles";

@customElement("matter-add-device-google-home-fallback")
class MatterAddDeviceGoogleHomeFallback extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _code = "";

  render() {
    return html`
      <div class="content">
        <ol>
          <li>
            ${this._localize(
              `ui.dialogs.matter-add-device.google_home_fallback.step_1`
            )}
          </li>
          <li>
            ${this._localize(
              `ui.dialogs.matter-add-device.google_home_fallback.step_2`,
              {
                linked_matter_apps_services: html`<b
                  >${this._localize(
                    `ui.dialogs.matter-add-device.google_home_fallback.linked_matter_apps_services`
                  )}</b
                >`,
              }
            )}
          </li>
          <li>
            ${this._localize(
              `ui.dialogs.matter-add-device.google_home_fallback.step_3`,
              {
                link_apps_services: html`<b
                  >${this._localize(
                    `ui.dialogs.matter-add-device.google_home_fallback.link_apps_services`
                  )}</b
                >`,
                use_pairing_code: html`<b
                  >${this._localize(
                    `ui.dialogs.matter-add-device.google_home_fallback.use_pairing_code`
                  )}</b
                >`,
              }
            )}
          </li>
        </ol>
        <br />
        <p>
          ${this._localize(
            `ui.dialogs.matter-add-device.google_home_fallback.code_instructions`
          )}
        </p>
        <ha-input
          label=${this._localize(
            `ui.dialogs.matter-add-device.google_home_fallback.pairing_code`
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
    "matter-add-device-google-home-fallback": MatterAddDeviceGoogleHomeFallback;
  }
}
