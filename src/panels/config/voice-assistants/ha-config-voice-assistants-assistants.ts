import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import type { CloudStatus } from "../../../data/cloud";
import { configContext } from "../../../data/context";
import type { ExposeEntitySettings } from "../../../data/expose";
import "../../../layouts/hass-tabs-subpage";
import type { HomeAssistantConfig, Route } from "../../../types";
import "./assist-current-device-pref";
import "./assist-pref";
import "./cloud-alexa-pref";
import "./cloud-discover";
import "./cloud-google-pref";
import { voiceAssistantTabs } from "./ha-config-voice-assistants";

@customElement("ha-config-voice-assistants-assistants")
export class HaConfigVoiceAssistantsAssistants extends LitElement {
  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ attribute: false }) public exposedEntities?: Record<
    string,
    ExposeEntitySettings
  >;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public route!: Route;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  protected render() {
    return html`
      <hass-tabs-subpage
        back-path="/config"
        .route=${this.route}
        .tabs=${voiceAssistantTabs}
      >
        <div class="content">
          ${
            isComponentLoaded(this._hassConfig.config, "assist_pipeline")
              ? html`
                  <assist-pref
                    .cloudStatus=${this.cloudStatus}
                    .exposedEntities=${this.exposedEntities}
                  ></assist-pref>
                `
              : nothing
          }
          ${
            this._hassConfig.auth.external?.config.hasAssistSettings
              ? html`
                  <assist-current-device-pref></assist-current-device-pref>
                `
              : nothing
          }
          ${
            this.cloudStatus?.logged_in
              ? html`
                  <cloud-alexa-pref
                    .exposedEntities=${this.exposedEntities}
                    .cloudStatus=${this.cloudStatus}
                  ></cloud-alexa-pref>
                  <cloud-google-pref
                    .exposedEntities=${this.exposedEntities}
                    .cloudStatus=${this.cloudStatus}
                  ></cloud-google-pref>
                `
              : html`<cloud-discover></cloud-discover>`
          }
        </div>
      </hass-tabs-subpage>
    `;
  }

  static styles = css`
    .content {
      padding: 28px var(--ha-content-gutter) 0;
      max-width: var(--ha-content-width-narrow);
      margin: 0 auto;
    }
    .content > * {
      display: block;
      margin-bottom: 24px;
    }
    a {
      text-decoration: none;
      color: inherit;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-voice-assistants-assistants": HaConfigVoiceAssistantsAssistants;
  }
}
