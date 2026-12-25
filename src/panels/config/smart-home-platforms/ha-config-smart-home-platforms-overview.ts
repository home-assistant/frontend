import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import type { HassConfig } from "home-assistant-js-websocket";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-card";
import "../../../components/ha-icon-next";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-nav";
import "../../../components/voice-assistant-brand-icon";
import type { CloudStatus } from "../../../data/cloud";
import { ConnectionSubscriptionController } from "../../../data/connection-subscription-controller";
import {
  configContext,
  internationalizationContext,
} from "../../../data/context";
import type { HomeKitOverview } from "../../../data/homekit";
import { subscribeHomeKit } from "../../../data/homekit";
import "../../../layouts/hass-subpage";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistantInternationalization } from "../../../types";
import "../ha-config-section";

interface PlatformRow {
  path: string;
  name: string;
  description?: string;
  assistant: "homekit" | "cloud.alexa" | "cloud.google_assistant";
}

@customElement("ha-config-smart-home-platforms-overview")
class HaConfigSmartHomePlatformsOverview extends LitElement {
  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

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

  @state() private _homekit?: HomeKitOverview;

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      enabled: () =>
        this._config !== undefined &&
        isComponentLoaded(this._config, "homekit"),
      subscribe: (connection) =>
        subscribeHomeKit(connection, (data) => {
          this._homekit = data.overview;
        }),
    });
  }

  private _pages = memoizeOne(
    (
      localize: LocalizeFunc,
      homekit: HomeKitOverview | undefined,
      cloudLoaded: boolean,
      cloudStatus: CloudStatus | undefined
    ): PlatformRow[] => {
      const base = "ui.panel.config.smart_home_platforms";
      const sharedCount = homekit
        ? homekit.bridges.reduce(
            (sum, bridge) => sum + bridge.entity_count,
            0
          ) + homekit.accessories.length
        : 0;
      // An enabled platform only works with an active subscription
      const active =
        cloudStatus?.logged_in === true && cloudStatus.active_subscription;
      // Enabled defaults to true, also before the account is linked
      const cloudDescription = (registered: boolean, enabled: boolean) => {
        if (!registered) {
          return localize(`${base}.status_not_set_up`);
        }
        if (!enabled) {
          return localize(`${base}.status_off`);
        }
        return localize(`${base}.${active ? "status_on" : "status_inactive"}`);
      };
      // No status until the cloud status is known, so nothing shows wrongly
      const notLoggedIn =
        cloudLoaded && !cloudStatus
          ? undefined
          : localize(`${base}.status_not_set_up`);
      return [
        {
          path: "/config/apple-home",
          name: localize(`${base}.apple_home`),
          description: !(homekit?.bridges.length || homekit?.accessories.length)
            ? localize(`${base}.status_not_set_up`)
            : homekit.enabled
              ? localize(`${base}.status_on_count`, { count: sharedCount })
              : localize(`${base}.status_off`),
          assistant: "homekit",
        },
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
    const title = this._i18n.localize(
      "ui.panel.config.dashboard.smart_home_platforms.main"
    );
    return html`
      <hass-subpage back-path="/config" .header=${title} .narrow=${this.narrow}>
        <ha-config-section .isWide=${this.isWide} full-width>
          <ha-card outlined>
            <ha-list-nav .ariaLabel=${title}>
              ${this._pages(
                this._i18n.localize,
                this._homekit,
                isComponentLoaded(this._config, "cloud"),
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
          <p class="hint">
            ${this._i18n.localize(
              "ui.panel.config.smart_home_platforms.entities_hint"
            )}
          </p>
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
        .hint {
          color: var(--secondary-text-color);
          margin-bottom: max(var(--ha-space-6), var(--safe-area-inset-bottom));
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
          .hint {
            padding-inline: var(--ha-content-gutter);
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
