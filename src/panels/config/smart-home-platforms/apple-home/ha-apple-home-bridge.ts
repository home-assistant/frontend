import { mdiBridge, mdiHome } from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property } from "lit/decorators";
import { formatListWithAnds } from "../../../../common/string/format-list";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-svg-icon";
import "../../../../components/progress/ha-progress-bar";
import type {
  HomeKitCatalog,
  HomeKitEntityInfo,
  HomeKitOverview,
} from "../../../../data/homekit";
import "../../../../layouts/hass-loading-screen";
import "../../../../layouts/hass-subpage";
import { haStyle } from "../../../../resources/styles";
import type { HomeAssistant } from "../../../../types";
import {
  APPLE_HOME_PATH,
  entityName,
  leaveWhenGone,
  pairingStatus,
  rulesTarget,
} from "./apple-home-helpers";
import { appleHomePageStyles } from "./apple-home-styles";
import "./ha-apple-home-cards";
import "./ha-apple-home-pairing";

@customElement("ha-apple-home-bridge")
class HaAppleHomeBridge extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public overview?: HomeKitOverview;

  @property({ attribute: false }) public itemId = "";

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public entities?: Record<
    string,
    HomeKitEntityInfo
  >;

  @property({ attribute: false }) public catalog?: HomeKitCatalog;

  private _leaving?: ReturnType<typeof setTimeout>;

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (
      this.overview &&
      !this.overview?.bridges.some((b) => b.entry_id === this.itemId) &&
      !this._leaving
    ) {
      this._leaving = leaveWhenGone(this, () => {
        this._leaving = undefined;
        return (
          Boolean(this.overview) &&
          !this.overview?.bridges.some((b) => b.entry_id === this.itemId)
        );
      });
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._leaving);
    this._leaving = undefined;
  }

  protected render(): TemplateResult {
    const bridge = this.overview?.bridges.find(
      (b) => b.entry_id === this.itemId
    );
    if (!this.overview || !bridge) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }
    const localize = this.hass.localize;
    const overview = this.overview;
    const index = overview.bridges.indexOf(bridge) + 1;
    const fill = Math.min(100, (bridge.entity_count / bridge.capacity) * 100);
    return html`
      <hass-subpage
        .hass=${this.hass}
        back-path=${APPLE_HOME_PATH}
        .header=${bridge.title}
        .narrow=${this.narrow}
      >
        <div class="content">
          <ha-card>
            <div class="status">
              <div class="bridge-icon">
                <ha-svg-icon
                  .path=${bridge.main ? mdiHome : mdiBridge}
                ></ha-svg-icon>
              </div>
              <div class="grow">
                <h2>${bridge.title}</h2>
                <p class="secondary">
                  <span class="dot ${bridge.paired ? "on" : "off"}"></span>
                  ${localize("ui.panel.config.apple_home.bridge.status", {
                    status: pairingStatus(localize, bridge),
                    count: bridge.entity_count,
                    capacity: bridge.capacity,
                  })}
                </p>
                <p class="secondary">
                  ${localize("ui.panel.config.apple_home.bridge.position", {
                    index,
                    count: overview.bridges.length,
                    port: bridge.port,
                  })}
                </p>
              </div>
            </div>
            <ha-progress-bar class="capacity" .value=${fill}></ha-progress-bar>
            ${
              !bridge.paired && bridge.setup_code
                ? html`<div class="pairing">
                    <ha-apple-home-pairing
                      .entry=${bridge}
                    ></ha-apple-home-pairing>
                  </div>`
                : nothing
            }
            ${
              bridge.no_longer_matching.length
                ? html`<ha-alert
                    alert-type="warning"
                    .title=${localize(
                      "ui.panel.config.apple_home.bridge.no_longer_matching",
                      { count: bridge.no_longer_matching.length }
                    )}
                  >
                    ${formatListWithAnds(
                      this.hass.locale,
                      bridge.no_longer_matching.map((entityId) =>
                        entityName(this.hass, entityId)
                      )
                    )}
                    <ha-button
                      slot="action"
                      class="alert-action"
                      href="/config/repairs"
                      size="s"
                      variant="warning"
                      appearance="plain"
                    >
                      ${localize("ui.panel.config.apple_home.bridge.open_repairs")}
                    </ha-button>
                  </ha-alert>`
                : nothing
            }
            ${
              bridge.waiting.length
                ? html`<ha-alert alert-type="warning">
                    ${localize("ui.panel.config.apple_home.bridge.full", {
                      count: bridge.waiting.length,
                    })}
                  </ha-alert>`
                : nothing
            }
            ${
              bridge.not_added.length
                ? html`<ha-alert alert-type="error">
                    ${localize("ui.panel.config.apple_home.bridge.not_added", {
                      count: bridge.not_added.length,
                      names: formatListWithAnds(
                        this.hass.locale,
                        bridge.not_added.map((entityId) =>
                          entityName(this.hass, entityId)
                        )
                      ),
                    })}
                  </ha-alert>`
                : nothing
            }
          </ha-card>

          <ha-apple-home-shared-card
            .hass=${this.hass}
            .bridge=${bridge}
            .rules=${rulesTarget(overview, bridge.entry_id).rules}
            .entities=${this.entities}
            .catalog=${this.catalog}
            .several=${this.overview!.bridges.length > 1}
          ></ha-apple-home-shared-card>

          ${
            // The user manages the bridges, so each has its own rules
            overview.management === "manual" && bridge.rules
              ? html`<ha-apple-home-share-card
                  .hass=${this.hass}
                  .rules=${bridge.rules}
                  .bridgeId=${bridge.entry_id}
                  .devices=${bridge.devices}
                  .catalog=${this.catalog}
                  .entities=${this.entities}
                ></ha-apple-home-share-card>`
              : nothing
          }

          <ha-apple-home-entry-settings
            .hass=${this.hass}
            .overview=${overview}
            .entry=${bridge}
          ></ha-apple-home-entry-settings>
        </div>
      </hass-subpage>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      appleHomePageStyles,
      css`
        .bridge-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: var(--ha-space-12);
          height: var(--ha-space-12);
          flex: none;
          border-radius: var(--ha-border-radius-circle);
          background-color: rgba(var(--rgb-primary-color), 0.12);
          color: var(--primary-color);
        }
        .capacity {
          display: block;
          margin: 0 var(--ha-space-4) var(--ha-space-4);
          --ha-progress-bar-track-height: var(--ha-space-1);
          --ha-progress-bar-indicator-color: var(--primary-color);
          --ha-progress-bar-track-color: var(--divider-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-apple-home-bridge": HaAppleHomeBridge;
  }
}
