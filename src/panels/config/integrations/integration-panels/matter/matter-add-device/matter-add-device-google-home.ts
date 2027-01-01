import { LitElement, html } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import "../../../../../../components/ha-icon-next";
import { sharedStyles } from "./matter-add-device-shared-styles";

@customElement("matter-add-device-google-home")
class MatterAddDeviceGoogleHome extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  render() {
    return html`
      <div class="content">
        <ol>
          <li>
            ${this._localize(`ui.dialogs.matter-add-device.google_home.step_1`)}
          </li>
          <li>
            ${this._localize(
              `ui.dialogs.matter-add-device.google_home.step_2`,
              {
                linked_matter_apps_services: html`<b
                  >${this._localize(
                    `ui.dialogs.matter-add-device.google_home.linked_matter_apps_services`
                  )}</b
                >`,
              }
            )}
          </li>
          <li>
            ${this._localize(
              `ui.dialogs.matter-add-device.google_home.step_3`,
              {
                link_apps_services: html`<b
                  >${this._localize(
                    `ui.dialogs.matter-add-device.google_home.link_apps_services`
                  )}</b
                >`,
                home_assistant: html`<b>Home Assistant</b>`,
              }
            )}
            <span
              class="link"
              type="button"
              tabindex="0"
              @keydown=${this._nextStep}
              @click=${this._nextStep}
            >
              ${this._localize(
                `ui.dialogs.matter-add-device.google_home.no_home_assistant`
              )}
            </span>
          </li>
          <li>
            ${this._localize(
              `ui.dialogs.matter-add-device.google_home.redirect`
            )}
          </li>
        </ol>
        <br />
      </div>
    `;
  }

  private _nextStep() {
    fireEvent(this, "step-selected", { step: "google_home_fallback" });
  }

  static styles = [sharedStyles];
}

declare global {
  interface HTMLElementTagNameMap {
    "matter-add-device-google-home": MatterAddDeviceGoogleHome;
  }
}
