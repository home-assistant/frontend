import { mdiDevices } from "@mdi/js";
import { css, html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-svg-icon";
import { configContext } from "../../../data/context";
import type { HomeAssistantConfig } from "../../../types";

@customElement("assist-current-device-pref")
export class AssistCurrentDevicePref extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  protected render() {
    return html`
      <ha-card outlined>
        <h1 class="card-header">
          <ha-svg-icon .path=${mdiDevices} class="header-icon"></ha-svg-icon>
          ${this._localize(
            "ui.panel.config.voice_assistants.assistants.current_device.title"
          )}
        </h1>
        <div class="card-content">
          <p>
            ${this._localize(
              "ui.panel.config.voice_assistants.assistants.current_device.description"
            )}
          </p>
        </div>
        <div class="card-actions">
          <ha-button appearance="plain" @click=${this._openSettings}>
            ${this._localize(
              "ui.panel.config.voice_assistants.assistants.current_device.open_settings"
            )}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private _openSettings() {
    this._hassConfig.auth.external!.fireMessage({
      type: "assist/settings",
    });
  }

  static styles = css`
    .card-header {
      display: flex;
      align-items: center;
    }
    .header-icon {
      height: 28px;
      margin-right: 16px;
      margin-inline-end: 16px;
      margin-inline-start: initial;
    }
    .card-actions {
      display: flex;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "assist-current-device-pref": AssistCurrentDevicePref;
  }
}
