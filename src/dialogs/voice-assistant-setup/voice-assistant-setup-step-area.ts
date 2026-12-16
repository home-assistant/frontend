import type { ContextType } from "@lit/context";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-area-picker";
import { apiContext, devicesContext } from "../../data/context";
import { updateDeviceRegistryEntry } from "../../data/device/device_registry";
import type { HomeAssistant } from "../../types";
import { showAlertDialog } from "../generic/show-dialog-box";
import { AssistantSetupStyles } from "./styles";

@customElement("ha-voice-assistant-setup-step-area")
export class HaVoiceAssistantSetupStepArea extends LitElement {
  @property({ attribute: false }) public deviceId!: string;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  @transform<HomeAssistant["devices"], string | undefined>({
    transformer: function (this: HaVoiceAssistantSetupStepArea, devices) {
      return devices?.[this.deviceId]?.area_id ?? undefined;
    },
    watch: ["deviceId"],
  })
  private _areaId?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected override render() {
    return html`<div class="content">
        <img
          src="/static/images/voice-assistant/area.png"
          alt="Casita Home Assistant logo"
        />
        <h1>
          ${this._localize(
            "ui.panel.config.voice_assistants.satellite_wizard.area.title"
          )}
        </h1>
        <p class="secondary">
          ${this._localize(
            "ui.panel.config.voice_assistants.satellite_wizard.area.secondary"
          )}
        </p>
        <ha-area-picker .value=${this._areaId}></ha-area-picker>
      </div>
      <div class="footer">
        <ha-button @click=${this._setArea}
          >${this._localize("ui.common.next")}</ha-button
        >
      </div>`;
  }

  private async _setArea() {
    const area = this.shadowRoot!.querySelector("ha-area-picker")!.value;
    if (!area) {
      showAlertDialog(this, {
        text: this._localize(
          "ui.panel.config.voice_assistants.satellite_wizard.area.no_selection"
        ),
      });
      return;
    }
    await updateDeviceRegistryEntry(this._api.callWS, this.deviceId, {
      area_id: area,
    });
    this._nextStep();
  }

  private _nextStep() {
    fireEvent(this, "next-step");
  }

  static styles = [
    AssistantSetupStyles,
    css`
      ha-area-picker {
        display: block;
        width: 100%;
        margin-bottom: 24px;
        text-align: initial;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-voice-assistant-setup-step-area": HaVoiceAssistantSetupStepArea;
  }
}
