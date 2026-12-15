import {
  mdiBell,
  mdiCellphoneCog,
  mdiDotsVertical,
  mdiMagnify,
  mdiMessageProcessingOutline,
  mdiPower,
  mdiRefresh,
} from "@mdi/js";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-card";
import "../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import "../../components/ha-icon-button";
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
import type { RepairsIssue } from "../../data/repairs";
import {
  severitySort,
  subscribeRepairsIssueRegistry,
} from "../../data/repairs";
import type { UpdateEntity } from "../../data/update";
import {
  checkForEntityUpdates,
  filterUpdateEntitiesParameterized,
} from "../../data/update";
import { showQuickBar } from "../../dialogs/quick-bar/show-dialog-quick-bar";
import { showRestartDialog } from "../../dialogs/restart/show-dialog-restart";
import { showVoiceCommandDialog } from "../../dialogs/voice-command-dialog/show-ha-voice-command-dialog";
import "../../layouts/hass-subpage";
import { SubscribeMixin } from "../../mixins/subscribe-mixin";
import { haStyle } from "../../resources/styles";
import type { HomeAssistant, Route } from "../../types";
import "../config/dashboard/ha-config-updates";
import "../config/repairs/ha-config-repairs";

/** How many repairs or updates the Library lists before linking to all. */
const shownCount = (total: number) => (total === 3 ? 3 : 2);

/**
 * The Library: every page the user can open, grouped by what it is to them.
 */
@customElement("ha-panel-library")
class HaPanelLibrary extends SubscribeMixin(LitElement) {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public route?: Route;

  @state() private _notificationsCount = 0;

  @state() private _repairs: RepairsIssue[] = [];

  public hassSubscribe(): UnsubscribeFunc[] {
    return [
      subscribeNotifications(this.hass.connection, (notifications) => {
        this._notificationsCount = notifications.length;
      }),
      ...(this.hass.user?.is_admin
        ? [
            subscribeRepairsIssueRegistry(this.hass.connection, (repairs) => {
              this._repairs = repairs.issues
                .filter((issue) => !issue.ignored)
                .sort(
                  (a, b) => severitySort[a.severity] - severitySort[b.severity]
                );
              this.hass.loadBackendTranslation("issues", [
                ...new Set(this._repairs.map((issue) => issue.domain)),
              ]);
            }),
          ]
        : []),
    ];
  }

  protected firstUpdated(changedProps: PropertyValues) {
    super.firstUpdated(changedProps);
    // Repairs, updates and the system actions use the Settings translations
    if (this.hass.user?.is_admin) {
      this.hass.loadFragmentTranslation("config");
    }
  }

  private _updates = memoizeOne(
    (
      states: HomeAssistant["states"],
      entities: HomeAssistant["entities"],
      formatEntityName: HomeAssistant["formatEntityName"]
    ): UpdateEntity[] =>
      filterUpdateEntitiesParameterized(
        states,
        formatEntityName,
        false,
        false
      ).filter((entity) => !entities[entity.entity_id]?.hidden)
  );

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
        ${this.hass.user?.is_admin ? this._renderMenu() : nothing}
        <div class="content">
          ${this.hass.user?.is_admin ? this._renderAttention() : nothing}
          ${this.narrow ? this._renderRailItems() : nothing}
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

  private _renderMenu() {
    const localize = this.hass.localize;
    return html`
      <ha-dropdown slot="toolbar-icon" @wa-select=${this._handleMenuAction}>
        <ha-icon-button
          slot="trigger"
          .label=${localize("ui.common.menu")}
          .path=${mdiDotsVertical}
        ></ha-icon-button>
        <ha-dropdown-item value="check-updates">
          ${localize("ui.panel.config.updates.check_updates")}
          <ha-svg-icon slot="icon" .path=${mdiRefresh}></ha-svg-icon>
        </ha-dropdown-item>
        <ha-dropdown-item value="restart">
          ${localize("ui.panel.config.system_dashboard.restart_homeassistant")}
          <ha-svg-icon slot="icon" .path=${mdiPower}></ha-svg-icon>
        </ha-dropdown-item>
      </ha-dropdown>
    `;
  }

  /** Repairs and updates that wait for the user, at the top of the Library. */
  private _renderAttention() {
    const updates = this._updates(
      this.hass.states,
      this.hass.entities,
      this.hass.formatEntityName
    );
    if (!this._repairs.length && !updates.length) {
      return nothing;
    }
    const localize = this.hass.localize;
    return html`
      <section>
        <h2>${localize("ui.navigation.needs_attention")}</h2>
        ${
          this._repairs.length
            ? html`
                <ha-card outlined>
                  <div class="attention-title" role="heading" aria-level="3">
                    <a href="/config/repairs?historyBack=1">
                      ${localize("ui.panel.config.repairs.title", {
                        count: this._repairs.length,
                      })}
                      <ha-icon-next></ha-icon-next>
                    </a>
                  </div>
                  <ha-config-repairs
                    .hass=${this.hass}
                    .narrow=${this.narrow}
                    .repairsIssues=${this._repairs.slice(
                      0,
                      shownCount(this._repairs.length)
                    )}
                  ></ha-config-repairs>
                </ha-card>
              `
            : nothing
        }
        ${
          updates.length
            ? html`
                <ha-card outlined>
                  <div class="attention-title" role="heading" aria-level="3">
                    <a href="/config/updates?historyBack=1">
                      ${localize("ui.panel.config.updates.title", {
                        count: updates.length,
                      })}
                      <ha-icon-next></ha-icon-next>
                    </a>
                  </div>
                  <ha-config-updates
                    .narrow=${this.narrow}
                    .updateEntities=${updates.slice(
                      0,
                      shownCount(updates.length)
                    )}
                  ></ha-config-updates>
                </ha-card>
              `
            : nothing
        }
      </section>
    `;
  }

  private _handleMenuAction(ev: HaDropdownSelectEvent) {
    switch (ev.detail.item.value) {
      case "check-updates":
        checkForEntityUpdates(this, this.hass);
        break;
      case "restart":
        showRestartDialog(this);
        break;
    }
  }

  /** On narrow screens the rail is gone, so what it holds besides the pins,
   * like the account, notifications, Search and Assist, is in the Library. */
  private _renderRailItems() {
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
            <ha-list-item-button
              .headline=${localize("ui.navigation.search")}
              @click=${this._showSearch}
            >
              <ha-svg-icon slot="start" .path=${mdiMagnify}></ha-svg-icon>
            </ha-list-item-button>
            ${
              isComponentLoaded(this.hass.config, "conversation")
                ? html`<ha-list-item-button
                    .headline=${localize("ui.navigation.assist")}
                    @click=${this._showAssist}
                  >
                    <ha-svg-icon
                      slot="start"
                      .path=${mdiMessageProcessingOutline}
                    ></ha-svg-icon>
                  </ha-list-item-button>`
                : nothing
            }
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

  private _showSearch() {
    showQuickBar(this, { showHint: this.hass.enableShortcuts });
  }

  private _showAssist() {
    showVoiceCommandDialog(this, this.hass, { pipeline_id: "last_used" });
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
      .attention-title {
        padding: var(--ha-space-4) var(--ha-space-4) var(--ha-space-2);
        font-size: var(--ha-font-size-l);
      }
      .attention-title a {
        display: inline-flex;
        align-items: center;
        gap: var(--ha-space-2);
        color: var(--primary-text-color);
        text-decoration: none;
      }
      .attention-title ha-icon-next {
        width: 20px;
        height: 20px;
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
