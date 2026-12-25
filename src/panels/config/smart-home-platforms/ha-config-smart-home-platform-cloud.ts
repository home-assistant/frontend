import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import type { HassConfig } from "home-assistant-js-websocket";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import type { CloudStatus } from "../../../data/cloud";
import {
  apiContext,
  configContext,
  entitiesContext,
  internationalizationContext,
} from "../../../data/context";
import type { ExposeEntitySettings } from "../../../data/expose";
import { listExposedEntities } from "../../../data/expose";
import "../../../components/animation/ha-fade-in";
import "../../../components/ha-spinner";
import "../../../layouts/hass-subpage";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantInternationalization,
} from "../../../types";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import "../voice-assistants/cloud-alexa-pref";
import "../voice-assistants/cloud-discover";
import "../voice-assistants/cloud-google-pref";

/** Amazon Alexa or Google Assistant, still on today's expose system. */
@customElement("ha-config-smart-home-platform-cloud")
class HaConfigSmartHomePlatformCloud extends LitElement {
  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ type: Boolean }) public narrow = false;

  @property() public platform: "alexa" | "google" = "alexa";

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  _entities!: HomeAssistant["entities"];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _config!: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _exposedEntities?: Record<string, ExposeEntitySettings>;

  // New entities can be exposed by default, which changes the cards' counts
  protected willUpdate(changedProps: PropertyValues): void {
    if (changedProps.has("_entities")) {
      this._fetchExposedEntities();
    }
  }

  private async _fetchExposedEntities() {
    this._exposedEntities = (
      await listExposedEntities(this._api.callWS)
    ).exposed_entities;
  }

  protected render(): TemplateResult {
    const title = this._i18n.localize(
      `ui.panel.config.smart_home_platforms.${this.platform}`
    );
    return html`
      <hass-subpage
        back-path="/config/smart-home-platforms"
        .header=${title}
        .narrow=${this.narrow}
      >
        <div class="content">${this._renderContent()}</div>
      </hass-subpage>
    `;
  }

  private _renderContent() {
    // Only the cloud integration fetches a status, so without it none is pending
    if (!this.cloudStatus && isComponentLoaded(this._config, "cloud")) {
      return html`<ha-fade-in class="loading" .delay=${500}>
        <ha-spinner></ha-spinner>
      </ha-fade-in>`;
    }
    if (!this.cloudStatus?.logged_in) {
      return html`<cloud-discover></cloud-discover>
        <p class="footnote">
          ${this._i18n.localize(
            "ui.panel.config.smart_home_platforms.manual_setup",
            {
              documentation: html`<a
                href=${documentationUrlForVersion(
                  this._config.version,
                  this.platform === "alexa"
                    ? "/integrations/alexa.smart_home/"
                    : "/integrations/google_assistant/"
                )}
                target="_blank"
                rel="noreferrer"
                >${this._i18n.localize(
                  "ui.panel.config.smart_home_platforms.documentation"
                )}</a
              >`,
            }
          )}
        </p>`;
    }
    return this.platform === "alexa"
      ? html`<cloud-alexa-pref
          .exposedEntities=${this._exposedEntities}
          .cloudStatus=${this.cloudStatus}
        ></cloud-alexa-pref>`
      : html`<cloud-google-pref
          .exposedEntities=${this._exposedEntities}
          .cloudStatus=${this.cloudStatus}
        ></cloud-google-pref>`;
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
    .footnote a {
      color: var(--primary-color);
    }
    .loading {
      display: flex;
      justify-content: center;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-smart-home-platform-cloud": HaConfigSmartHomePlatformCloud;
  }
}
