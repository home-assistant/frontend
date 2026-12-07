import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import type { CloudStatus } from "../../../data/cloud";
import type { ExposeEntitySettings } from "../../../data/expose";
import { listExposedEntities } from "../../../data/expose";
import "../../../layouts/hass-subpage";
import type { HomeAssistant } from "../../../types";
import "../voice-assistants/cloud-alexa-pref";
import "../voice-assistants/cloud-discover";
import "../voice-assistants/cloud-google-pref";

/** Amazon Alexa or Google Assistant, still on today's expose system. */
@customElement("ha-config-smart-home-platform-cloud")
class HaConfigSmartHomePlatformCloud extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ type: Boolean }) public narrow = false;

  @property() public platform: "alexa" | "google" = "alexa";

  @state() private _exposedEntities?: Record<string, ExposeEntitySettings>;

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._fetchExposedEntities();
  }

  private async _fetchExposedEntities() {
    this._exposedEntities = (
      await listExposedEntities(this.hass)
    ).exposed_entities;
  }

  protected render(): TemplateResult {
    const title = this.hass.localize(
      `ui.panel.config.smart_home_platforms.${this.platform}`
    );
    return html`
      <hass-subpage
        .hass=${this.hass}
        back-path="/config/smart-home-platforms"
        .header=${title}
        .narrow=${this.narrow}
      >
        <div class="content">
          ${
            !this.cloudStatus?.logged_in
              ? html`<cloud-discover .hass=${this.hass}></cloud-discover>
                  <p class="footnote">
                    ${this.hass.localize(
                      "ui.panel.config.smart_home_platforms.manual_setup"
                    )}
                  </p>`
              : this.platform === "alexa"
                ? html`<cloud-alexa-pref
                    .hass=${this.hass}
                    .exposedEntities=${this._exposedEntities}
                    .cloudStatus=${this.cloudStatus}
                  ></cloud-alexa-pref>`
                : html`<cloud-google-pref
                    .hass=${this.hass}
                    .exposedEntities=${this._exposedEntities}
                    .cloudStatus=${this.cloudStatus}
                  ></cloud-google-pref>`
          }
        </div>
      </hass-subpage>
    `;
  }

  static styles = css`
    .content {
      padding: var(--ha-space-7) var(--ha-content-gutter) 0;
      max-width: var(--ha-content-width-narrow);
      margin: 0 auto;
    }
    .content > * {
      display: block;
      margin-bottom: var(--ha-space-6);
    }
    .footnote {
      color: var(--secondary-text-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-smart-home-platform-cloud": HaConfigSmartHomePlatformCloud;
  }
}
