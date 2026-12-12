import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import "../../../components/ha-card";
import "../../../components/ha-icon-next";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-nav";
import "../../../components/voice-assistant-brand-icon";
import type { CloudStatus } from "../../../data/cloud";
import "../../../layouts/hass-subpage";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistant } from "../../../types";
import "../ha-config-section";

interface PlatformRow {
  path: string;
  name: string;
  description?: string;
  assistant: "cloud.alexa" | "cloud.google_assistant";
}

@customElement("ha-config-smart-home-platforms-overview")
class HaConfigSmartHomePlatformsOverview extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  private _pages = memoizeOne(
    (
      localize: HomeAssistant["localize"],
      cloudLoaded: boolean,
      cloudStatus: CloudStatus | undefined
    ): PlatformRow[] => {
      const base = "ui.panel.config.smart_home_platforms";
      // Enabled defaults to true, also before the account is linked
      const cloudDescription = (registered: boolean, enabled: boolean) =>
        registered
          ? localize(`${base}.${enabled ? "status_on" : "status_off"}`)
          : localize(`${base}.status_not_set_up`);
      // No status until the cloud status is known, so nothing shows wrongly
      const notLoggedIn =
        cloudLoaded && !cloudStatus
          ? undefined
          : localize(`${base}.status_not_set_up`);
      return [
        {
          path: "/config/smart-home-platforms/alexa",
          name: localize(`${base}.alexa`),
          description: cloudStatus?.logged_in
            ? cloudDescription(
                cloudStatus.alexa_registered,
                cloudStatus.prefs.alexa_enabled
              )
            : notLoggedIn,
          assistant: "cloud.alexa",
        },
        {
          path: "/config/smart-home-platforms/google",
          name: localize(`${base}.google`),
          description: cloudStatus?.logged_in
            ? cloudDescription(
                cloudStatus.google_registered,
                cloudStatus.prefs.google_enabled
              )
            : notLoggedIn,
          assistant: "cloud.google_assistant",
        },
      ];
    }
  );

  protected render(): TemplateResult {
    const title = this.hass.localize(
      "ui.panel.config.dashboard.smart_home_platforms.main"
    );
    return html`
      <hass-subpage
        .hass=${this.hass}
        back-path="/config"
        .header=${title}
        .narrow=${this.narrow}
      >
        <ha-config-section .isWide=${this.isWide} full-width>
          <ha-card outlined>
            <ha-list-nav .ariaLabel=${title}>
              ${this._pages(
                this.hass.localize,
                isComponentLoaded(this.hass.config, "cloud"),
                this.cloudStatus
              ).map(
                (page) => html`
                  <ha-list-item-button
                    .href=${page.path}
                    .headline=${page.name}
                    .supportingText=${page.description}
                  >
                    <voice-assistant-brand-icon
                      slot="start"
                      .voiceAssistantId=${page.assistant}
                    ></voice-assistant-brand-icon>
                    ${
                      !this.narrow
                        ? html`<ha-icon-next slot="end"></ha-icon-next>`
                        : ""
                    }
                  </ha-list-item-button>
                `
              )}
            </ha-list-nav>
          </ha-card>
        </ha-config-section>
      </hass-subpage>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        ha-config-section {
          margin: auto;
          margin-top: -32px;
          max-width: var(--ha-content-width-narrow);
          padding-inline: var(--ha-content-gutter);
        }
        ha-card {
          overflow: hidden;
        }
        voice-assistant-brand-icon {
          display: block;
          padding: var(--ha-space-2);
        }
        ha-icon-next {
          color: var(--secondary-text-color);
        }
        @media all and (max-width: 600px) {
          ha-card {
            border-width: 1px 0;
            border-radius: var(--ha-border-radius-square);
            box-shadow: unset;
          }
          ha-config-section {
            margin-top: -42px;
            padding-inline: 0;
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-smart-home-platforms-overview": HaConfigSmartHomePlatformsOverview;
  }
}
