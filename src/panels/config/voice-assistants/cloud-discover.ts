import { mdiMicrophoneMessage, mdiOpenInNew } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import type { HassConfig } from "home-assistant-js-websocket";
import { customElement, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-svg-icon";
import "../../../components/voice-assistant-brand-icon";
import { configContext } from "../../../data/context";
import type { HomeAssistantConfig } from "../../../types";

@customElement("cloud-discover")
export class CloudDiscover extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: (value) => value?.config,
  })
  private _config!: HassConfig;

  protected render() {
    return html`
      <ha-card outlined>
        <div class="card-content">
          <h1 class="header">
            ${this._localize(
              "ui.panel.config.voice_assistants.assistants.cloud.title",
              {
                home_assistant_cloud: html`
                  <span class="no-wrap">Home Assistant Link</span>
                `,
              }
            )}
          </h1>
          <div class="features">
            <div class="feature">
              <div class="logos">
                <div class="round-icon">
                  <ha-svg-icon .path=${mdiMicrophoneMessage}></ha-svg-icon>
                </div>
              </div>
              <h2>
                ${this._localize(
                  "ui.panel.config.voice_assistants.assistants.cloud.features.speech.title"
                )}
                <span class="no-wrap"></span>
              </h2>
              <p>
                ${this._localize(
                  "ui.panel.config.voice_assistants.assistants.cloud.features.speech.text"
                )}
              </p>
            </div>
            <div class="feature">
              <div class="logos">
                <voice-assistant-brand-icon
                  .voiceAssistantId=${"cloud.google_assistant"}
                >
                </voice-assistant-brand-icon>
                <voice-assistant-brand-icon .voiceAssistantId=${"cloud.alexa"}>
                </voice-assistant-brand-icon>
              </div>
              <h2>
                ${this._localize(
                  "ui.panel.config.voice_assistants.assistants.cloud.features.assistants.title"
                )}
              </h2>
              <p>
                ${this._localize(
                  "ui.panel.config.voice_assistants.assistants.cloud.features.assistants.text"
                )}
              </p>
            </div>
          </div>
          <div class="more">
            <ha-button
              appearance="plain"
              size="s"
              href="https://www.nabucasa.com"
              target="_blank"
              rel="noreferrer"
            >
              ${this._localize(
                "ui.panel.config.voice_assistants.assistants.cloud.and_more"
              )}
              <ha-svg-icon slot="end" .path=${mdiOpenInNew}></ha-svg-icon>
            </ha-button>
          </div>
        </div>
        ${
          isComponentLoaded(this._config, "cloud")
            ? html`
                <div class="card-actions">
                  <ha-button appearance="plain" href="/config/cloud/login">
                    ${this._localize(
                      "ui.panel.config.voice_assistants.assistants.cloud.sign_in"
                    )}
                  </ha-button>
                  <ha-button href="/config/cloud/register" appearance="filled">
                    ${this._localize(
                      "ui.panel.config.voice_assistants.assistants.cloud.try_one_month"
                    )}
                  </ha-button>
                </div>
              `
            : nothing
        }
      </ha-card>
    `;
  }

  static styles = css`
    ha-card {
      display: flex;
      flex-direction: column;
    }
    .card-content {
      padding: 24px 16px;
    }
    .card-actions {
      display: flex;
      justify-content: space-between;
    }
    .header {
      font-size: var(--ha-font-size-3xl);
      font-weight: var(--ha-font-weight-normal);
      line-height: var(--ha-line-height-condensed);
      text-align: center;
      max-width: 600px;
      margin: 0 auto 8px auto;
    }
    @media (min-width: 800px) {
      .header {
        font-size: var(--ha-font-size-4xl);
        line-height: var(--ha-line-height-condensed);
        margin-bottom: 16px;
      }
    }
    .features {
      display: grid;
      grid-template-columns: auto;
      grid-gap: var(--ha-space-4);
      padding: 16px;
    }
    @media (min-width: 600px) {
      .features {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    .feature {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      margin-bottom: 16px;
    }
    .feature .logos {
      margin-bottom: 16px;
      display: flex;
      gap: var(--ha-space-4);
    }
    .feature .logos > * {
      width: 40px;
      height: 40px;
    }
    .round-icon {
      border-radius: var(--ha-border-radius-circle);
      color: #6e41ab;
      background-color: #e8dcf7;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: var(--ha-font-size-2xl);
    }
    .feature h2 {
      font-size: var(--ha-font-size-l);
      font-weight: var(--ha-font-weight-medium);
      line-height: var(--ha-line-height-normal);
      margin-top: 0;
      margin-bottom: 8px;
    }
    .feature p {
      font-size: var(--ha-font-size-m);
      font-weight: var(--ha-font-weight-normal);
      line-height: var(--ha-line-height-condensed);
      margin: 0;
    }
    .more {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .more a {
      text-decoration: none;
      color: var(--primary-color);
      font-size: var(--ha-font-size-m);
      font-weight: var(--ha-font-weight-medium);
    }
    .more a ha-svg-icon {
      --mdc-icon-size: 16px;
    }
    .no-wrap {
      white-space: nowrap;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "cloud-discover": CloudDiscover;
  }
}
