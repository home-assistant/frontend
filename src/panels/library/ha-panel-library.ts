import { mdiBell, mdiCellphoneCog } from "@mdi/js";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-card";
import "../../components/ha-icon";
import "../../components/ha-icon-next";
import "../../components/ha-svg-icon";
import "../../components/item/ha-list-item-button";
import "../../components/list/ha-list-nav";
import "../../components/user/ha-user-badge";
import type { NavigationDestination } from "../../data/navigation";
import {
  computeNavigationDestinations,
  NAVIGATION_GROUPS,
} from "../../data/navigation";
import { getDefaultPanelUrlPath } from "../../data/panel";
import { subscribeNotifications } from "../../data/persistent_notification";
import "../../layouts/hass-subpage";
import { SubscribeMixin } from "../../mixins/subscribe-mixin";
import { haStyle } from "../../resources/styles";
import type { HomeAssistant, Route } from "../../types";

/**
 * The Library: every page the user can open, grouped by what it is to them.
 */
@customElement("ha-panel-library")
class HaPanelLibrary extends SubscribeMixin(LitElement) {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public route?: Route;

  @state() private _notificationsCount = 0;

  public hassSubscribe(): UnsubscribeFunc[] {
    return [
      subscribeNotifications(this.hass.connection, (notifications) => {
        this._notificationsCount = notifications.length;
      }),
    ];
  }

  protected render() {
    const localize = this.hass.localize;
    const destinations = computeNavigationDestinations(
      this.hass.panels,
      getDefaultPanelUrlPath(this.hass),
      this.hass.config,
      localize,
      this.hass.locale
    );
    const appSettings = this.hass.auth.external?.config.hasSettingsScreen;

    return html`
      <hass-subpage
        .hass=${this.hass}
        .narrow=${this.narrow}
        .header=${localize("ui.navigation.library")}
        main-page
      >
        <div class="content">
          ${this.narrow ? this._renderAccount() : nothing}
          ${NAVIGATION_GROUPS.map((group) => {
            const inGroup = destinations.filter((d) => d.group === group);
            const extra =
              group === "system" && appSettings
                ? this._renderAppSettings()
                : nothing;
            if (!inGroup.length && extra === nothing) {
              return nothing;
            }
            const title = localize(`ui.navigation.groups.${group}`);
            return html`
              <section>
                <h2>${title}</h2>
                <ha-card outlined>
                  <ha-list-nav .ariaLabel=${title}>
                    ${inGroup.map((destination) =>
                      this._renderDestination(destination)
                    )}
                    ${extra}
                  </ha-list-nav>
                </ha-card>
              </section>
            `;
          })}
        </div>
      </hass-subpage>
    `;
  }

  /** On narrow screens the rail is gone, so the account and notifications
   * live at the top of the Library. */
  private _renderAccount() {
    const localize = this.hass.localize;
    return html`
      <section>
        <ha-card outlined>
          <ha-list-nav .ariaLabel=${localize("panel.profile")}>
            <ha-list-item-button
              href="/profile"
              .headline=${this.hass.user?.name}
              .supportingText=${localize("panel.profile")}
            >
              <ha-user-badge
                slot="start"
                .user=${this.hass.user}
              ></ha-user-badge>
              <ha-icon-next slot="end"></ha-icon-next>
            </ha-list-item-button>
            <ha-list-item-button
              .headline=${localize("ui.notification_drawer.title")}
              @click=${this._showNotifications}
            >
              <ha-svg-icon slot="start" .path=${mdiBell}></ha-svg-icon>
              ${
                this._notificationsCount
                  ? html`<span class="badge" slot="end"
                      >${this._notificationsCount}</span
                    >`
                  : nothing
              }
            </ha-list-item-button>
          </ha-list-nav>
        </ha-card>
      </section>
    `;
  }

  private _renderDestination(destination: NavigationDestination) {
    return html`
      <ha-list-item-button
        .href=${destination.path}
        .headline=${destination.title}
      >
        ${
          destination.iconPath
            ? html`<ha-svg-icon
                slot="start"
                .path=${destination.iconPath}
              ></ha-svg-icon>`
            : html`<ha-icon slot="start" .icon=${destination.icon}></ha-icon>`
        }
        <ha-icon-next slot="end"></ha-icon-next>
      </ha-list-item-button>
    `;
  }

  private _renderAppSettings() {
    return html`
      <ha-list-item-button
        .headline=${this.hass.localize("ui.sidebar.external_app_configuration")}
        @click=${this._showAppSettings}
      >
        <ha-svg-icon slot="start" .path=${mdiCellphoneCog}></ha-svg-icon>
      </ha-list-item-button>
    `;
  }

  private _showNotifications() {
    fireEvent(this, "hass-show-notifications");
  }

  private _showAppSettings() {
    this.hass.auth.external!.fireMessage({ type: "config_screen/show" });
  }

  static styles = [
    haStyle,
    css`
      .content {
        box-sizing: border-box;
        max-width: 1040px;
        margin: 0 auto;
        padding: var(--ha-space-4);
        padding-bottom: calc(
          var(--ha-space-4) + var(--safe-area-inset-bottom, 0px)
        );
        display: flex;
        flex-direction: column;
        gap: var(--ha-space-6);
      }
      section {
        display: flex;
        flex-direction: column;
        gap: var(--ha-space-2);
      }
      h2 {
        margin: 0;
        padding-inline-start: var(--ha-space-4);
        font-size: var(--ha-font-size-l);
        font-weight: var(--ha-font-weight-bold);
        line-height: var(--ha-line-height-condensed);
      }
      ha-card {
        overflow: hidden;
      }
      ha-svg-icon[slot="start"],
      ha-icon[slot="start"] {
        color: var(--secondary-text-color);
      }
      ha-user-badge {
        width: var(--ha-space-8);
        height: var(--ha-space-8);
      }
      ha-icon-next {
        color: var(--secondary-text-color);
      }
      .badge {
        min-width: var(--ha-space-5);
        box-sizing: border-box;
        padding: 0 var(--ha-space-2);
        border-radius: var(--ha-border-radius-pill);
        background-color: var(--accent-color);
        color: var(--text-accent-color, var(--text-primary-color));
        font-size: var(--ha-font-size-s);
        line-height: var(--ha-space-5);
        text-align: center;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-library": HaPanelLibrary;
  }
}
