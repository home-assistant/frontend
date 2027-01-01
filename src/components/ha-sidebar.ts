import {
  mdiBell,
  mdiCellphoneCog,
  mdiCog,
  mdiMenu,
  mdiMenuOpen,
  mdiOpenInNew,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type {
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { PropertyDeclaration, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import { consume } from "../common/decorators/consume";
import { consumeStates } from "../common/decorators/consume-context-entry";
import { fireEvent } from "../common/dom/fire_event";
import { stringCompare } from "../common/string/compare";
import { appPanelQueryParamConfig } from "../common/url/app-panel-query-params";
import { createQueryString } from "../common/url/query-params";
import { computeRTL } from "../common/util/compute_rtl";
import {
  configContext,
  connectionContext,
  entitiesContext,
  internationalizationContext,
  uiContext,
} from "../data/context";
import { ConnectionSubscriptionController } from "../data/connection-subscription-controller";
import {
  getLegacySidebarSetting,
  subscribeFrontendUserData,
} from "../data/frontend";
import type { ActionHandlerEvent } from "../data/lovelace/action_handler";
import {
  APP_PANEL,
  FIXED_PANELS,
  getDefaultPanelUrlPath,
  getPanelIcon,
  getPanelIconPath,
  getPanelTitle,
  getSelectedPanelUrlPath,
} from "../data/panel";
import type { PersistentNotification } from "../data/persistent_notification";
import { subscribeNotifications } from "../data/persistent_notification";
import { subscribeRepairsIssueRegistry } from "../data/repairs";
import { subscribeSystemState } from "../data/system_state";
import { countInstallableUpdates } from "../data/update";
import { showEditSidebarDialog } from "../dialogs/sidebar/show-dialog-edit-sidebar";
import { ScrollableFadeMixin } from "../mixins/scrollable-fade-mixin";
import { actionHandler } from "../panels/lovelace/common/directives/action-handler-directive";
import { haStyleScrollbar } from "../resources/styles";
import type { HomeAssistant, PanelInfo, Route } from "../types";
import { isMobileClient } from "../util/is_mobile";
import "./animation/ha-fade-in";
import "./ha-icon";
import "./ha-icon-button";
import "./ha-spinner";
import "./ha-svg-icon";
import "./ha-tooltip";
import "./item/ha-list-item-button";
import "./list/ha-list-nav";
import "./user/ha-user-badge";

const SORT_VALUE_URL_PATHS = {
  energy: 1,
  map: 2,
  logbook: 3,
  history: 4,
};

const panelSorter = (
  reverseSort: string[],
  defaultPanel: string,
  a: PanelInfo,
  b: PanelInfo,
  language: string
) => {
  const indexA = reverseSort.indexOf(a.url_path);
  const indexB = reverseSort.indexOf(b.url_path);
  if (indexA !== indexB) {
    if (indexA < indexB) {
      return 1;
    }
    return -1;
  }
  return defaultPanelSorter(defaultPanel, a, b, language);
};

const defaultPanelSorter = (
  defaultPanel: string,
  a: PanelInfo,
  b: PanelInfo,
  language: string
) => {
  // Put all the Lovelace at the top.
  const aLovelace = a.component_name === "lovelace";
  const bLovelace = b.component_name === "lovelace";

  if (a.url_path === defaultPanel) {
    return -1;
  }
  if (b.url_path === defaultPanel) {
    return 1;
  }

  if (aLovelace && bLovelace) {
    return stringCompare(a.title!, b.title!, language);
  }
  if (aLovelace && !bLovelace) {
    return -1;
  }
  if (bLovelace) {
    return 1;
  }

  const aBuiltIn = a.url_path in SORT_VALUE_URL_PATHS;
  const bBuiltIn = b.url_path in SORT_VALUE_URL_PATHS;

  if (aBuiltIn && bBuiltIn) {
    return SORT_VALUE_URL_PATHS[a.url_path] - SORT_VALUE_URL_PATHS[b.url_path];
  }
  if (aBuiltIn) {
    return -1;
  }
  if (bBuiltIn) {
    return 1;
  }
  // both not built in, sort by title
  return stringCompare(a.title!, b.title!, language);
};

export const computePanels = memoizeOne(
  (
    panels: HomeAssistant["panels"],
    defaultPanel: string,
    panelsOrder: string[],
    hiddenPanels: string[],
    locale: HomeAssistant["locale"]
  ): [PanelInfo[], PanelInfo[]] => {
    if (!panels) {
      return [[], []];
    }

    const beforeSpacer: PanelInfo[] = [];

    const allPanels = Object.values(panels).filter(
      (panel) => !FIXED_PANELS.includes(panel.url_path)
    );

    allPanels.forEach((panel) => {
      const isDefaultPanel = panel.url_path === defaultPanel;

      if (
        !isDefaultPanel &&
        (!panel.title ||
          panel.show_in_sidebar === false ||
          hiddenPanels.includes(panel.url_path) ||
          (panel.default_visible === false &&
            !panelsOrder.includes(panel.url_path)))
      ) {
        return;
      }
      beforeSpacer.push(panel);
    });

    const reverseSort = [...panelsOrder].reverse();

    beforeSpacer.sort((a, b) =>
      panelSorter(reverseSort, defaultPanel, a, b, locale.language)
    );

    return [beforeSpacer, []];
  }
);

@customElement("ha-sidebar")
class HaSidebar extends ScrollableFadeMixin(LitElement) {
  // Not reactive and never read here. Kept for custom sidebar plugins that
  // read `sidebar.hass`.
  public hass?: HomeAssistant;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: "always-expand", type: Boolean })
  public alwaysExpand = false;

  @property({ attribute: "sidebar-title" }) public sidebarTitle =
    "Home Assistant";

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection?: ContextType<typeof connectionContext>;

  @state() private _notifications?: PersistentNotification[];

  @consumeStates({ filter: (entityId) => entityId.startsWith("update.") })
  private _updateStates: HassEntityStates = {};

  @state() private _updatesCount = 0;

  @state() private _issuesCount = 0;

  @state() private _restartRequired = false;

  @state() private _panelOrder?: string[];

  @state() private _hiddenPanels?: string[];

  private _unsubPersistentNotifications: UnsubscribeFunc | undefined;

  private _resubscribeNotificationsOnConnect = false;

  private _isAdmin = () => this._config?.user?.is_admin === true;

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeFrontendUserData(connection, "sidebar", ({ value }) => {
          this._panelOrder =
            value?.panelOrder ??
            getLegacySidebarSetting("sidebarPanelOrder") ??
            [];
          this._hiddenPanels =
            value?.hiddenPanels ??
            getLegacySidebarSetting("sidebarHiddenPanels") ??
            [];
        }),
    });
    new ConnectionSubscriptionController(this, {
      enabled: this._isAdmin,
      subscribe: (connection) =>
        subscribeRepairsIssueRegistry(connection, (repairs) => {
          this._issuesCount = repairs.issues.filter(
            (issue) => !issue.ignored
          ).length;
        }),
    });
    new ConnectionSubscriptionController(this, {
      enabled: this._isAdmin,
      subscribe: (connection) =>
        subscribeSystemState(connection, (systemState) => {
          this._restartRequired =
            systemState.home_assistant_restart_required ||
            systemState.host_reboot_required;
        }),
    });
  }

  @query(".before-spacer") private _scrollableList?: HTMLDivElement;

  protected get scrollableElement(): HTMLElement | null {
    return this._scrollableList as HTMLElement | null;
  }

  public override requestUpdate(
    name?: PropertyKey,
    oldValue?: unknown,
    options?: PropertyDeclaration
  ) {
    if (name === "_updateStates" || name === "_entities") {
      this._updatesCount = countInstallableUpdates(
        this._updateStates,
        this._entities
      );
    }
    super.requestUpdate(name, oldValue, options);
  }

  protected render() {
    if (!this._ui || !this._config || !this._i18n) {
      return nothing;
    }

    // prettier-ignore
    return html`
      ${this._renderHeader()}
      ${this._renderAllPanels()}`;
  }

  private _computeSidebarPanels(): [PanelInfo[], PanelInfo[]] | undefined {
    if (!this._panelOrder || !this._hiddenPanels) {
      return undefined;
    }
    return computePanels(
      this._ui.panels,
      getDefaultPanelUrlPath(
        this._config.userData,
        this._config.systemData,
        this._ui.panels
      ),
      this._panelOrder,
      this._hiddenPanels,
      this._i18n.locale
    );
  }

  private _computeSelectedPanel(
    sidebarPanels: [PanelInfo[], PanelInfo[]] | undefined,
    route: Route | undefined
  ): string {
    if (!route) {
      return this._ui.panelUrl;
    }
    const urlPaths = (sidebarPanels ?? [[], []])
      .flat()
      .map((panel) => panel.url_path);
    return getSelectedPanelUrlPath(urlPaths, route.path);
  }

  protected shouldUpdate(changedProps: PropertyValues): boolean {
    if (
      changedProps.has("expanded") ||
      changedProps.has("narrow") ||
      changedProps.has("alwaysExpand") ||
      changedProps.has("_updatesCount") ||
      changedProps.has("_issuesCount") ||
      changedProps.has("_restartRequired") ||
      changedProps.has("_notifications") ||
      changedProps.has("_hiddenPanels") ||
      changedProps.has("_panelOrder") ||
      changedProps.has("_contentScrolled") ||
      changedProps.has("_contentScrollable") ||
      changedProps.has("_connection")
    ) {
      return true;
    }
    if (!this._ui || !this._config || !this._i18n) {
      return false;
    }
    const oldUi = changedProps.get("_ui") as typeof this._ui;
    const oldConfig = changedProps.get("_config") as typeof this._config;
    const oldI18n = changedProps.get("_i18n") as typeof this._i18n;
    if (
      (changedProps.has("_ui") &&
        (!oldUi ||
          this._ui.panels !== oldUi.panels ||
          this._ui.panelUrl !== oldUi.panelUrl ||
          this._ui.dockedSidebar !== oldUi.dockedSidebar)) ||
      (changedProps.has("_config") &&
        (!oldConfig ||
          this._config.user !== oldConfig.user ||
          this._config.userData !== oldConfig.userData ||
          this._config.systemData !== oldConfig.systemData ||
          this._config.auth !== oldConfig.auth)) ||
      (changedProps.has("_i18n") &&
        (!oldI18n ||
          this._i18n.localize !== oldI18n.localize ||
          this._i18n.locale !== oldI18n.locale ||
          this._i18n.language !== oldI18n.language ||
          this._i18n.translationMetadata !== oldI18n.translationMetadata))
    ) {
      return true;
    }
    if (changedProps.has("route")) {
      const sidebarPanels = this._computeSidebarPanels();
      const oldRoute = changedProps.get("route") as Route | undefined;
      return (
        this._computeSelectedPanel(sidebarPanels, oldRoute) !==
        this._computeSelectedPanel(sidebarPanels, this.route)
      );
    }
    return false;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("_config") && !this._isAdmin()) {
      this._issuesCount = 0;
      this._restartRequired = false;
    }
    if (changedProps.has("_connection")) {
      const oldConnection = changedProps.get("_connection") as
        typeof this._connection | undefined;
      const connection = this._connection;
      if (
        this.isConnected &&
        connection &&
        (connection.connection !== oldConnection?.connection ||
          (oldConnection?.connected === false && connection.connected))
      ) {
        this._subscribePersistentNotifications();
      }
    }
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this._resubscribeNotificationsOnConnect && this._connection) {
      this._resubscribeNotificationsOnConnect = false;
      this._subscribePersistentNotifications();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    if (this._unsubPersistentNotifications) {
      this._resubscribeNotificationsOnConnect = true;
      this._unsubPersistentNotifications();
      this._unsubPersistentNotifications = undefined;
    }
  }

  private _subscribePersistentNotifications(): void {
    this._unsubPersistentNotifications?.();
    this._unsubPersistentNotifications = subscribeNotifications(
      this._connection!.connection,
      (notifications) => {
        this._notifications = notifications;
      }
    );
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (changedProps.has("alwaysExpand")) {
      this.toggleAttribute("expanded", this.alwaysExpand);
    }
  }

  private _renderHeader() {
    return html`<div
      class="menu"
      @action=${this._handleAction}
      .actionHandler=${actionHandler({
        hasHold: true,
      })}
    >
      ${
        !this.narrow
          ? html`
              <ha-icon-button
                .label=${this._i18n.localize("ui.sidebar.sidebar_toggle")}
                .path=${
                  this._ui.dockedSidebar === "docked" ? mdiMenuOpen : mdiMenu
                }
                @action=${this._toggleSidebar}
              ></ha-icon-button>
            `
          : nothing
      }
      <div class="title">${this.sidebarTitle}</div>
    </div>`;
  }

  private _renderAllPanels() {
    const sidebarPanels = this._computeSidebarPanels();
    const selectedPanel = this._computeSelectedPanel(sidebarPanels, this.route);
    const renderList = (content, cls: string, scrollable: boolean) =>
      html`<ha-list-nav
        class=${classMap({
          "ha-scrollbar": scrollable,
          [cls]: true,
        })}
        >${content}</ha-list-nav
      >`;

    if (!sidebarPanels) {
      return html`<div class="panels-list">
        <div class="wrapper">
          ${renderList(
            html`<slot name="main-navigation">
              <ha-fade-in .delay=${500}>
                <ha-spinner size="small"></ha-spinner>
              </ha-fade-in>
            </slot>`,
            "before-spacer",
            true
          )}
          ${this.renderScrollableFades()}
        </div>
        ${this._renderSpacer()}
        ${renderList(
          html`<slot name="fixed-navigation">
            ${this._renderFixedPanels(selectedPanel)}
          </slot>`,
          "after-spacer",
          false
        )}
      </div>`;
    }

    const [beforeSpacer, afterSpacer] = sidebarPanels;

    // prettier-ignore
    return html`<div class="panels-list">
      <div class="wrapper">
        ${renderList(
      html`<slot name="main-navigation">
        ${this._renderPanels(beforeSpacer, selectedPanel)}
      </slot>`,
      "before-spacer",
      true
    )}
        ${this.renderScrollableFades()}
      </div>
      ${this._renderSpacer()}
      ${renderList(
      html`<slot name="fixed-navigation">
          ${this._renderPanels(afterSpacer, selectedPanel)}
          ${this._renderFixedPanels(selectedPanel)}
        </slot>`,
      "after-spacer",
      false
    )}
    </div>`;
  }

  private _renderFixedPanels(selectedPanel: string) {
    // prettier-ignore
    return html`
      ${this._config.user?.is_admin
        ? this._renderConfiguration(selectedPanel)
        : this._renderExternalConfiguration()}
      ${this._renderNotifications()}
      ${this._renderUserItem(selectedPanel)}
    `;
  }

  private _renderPanels(panels: PanelInfo[], selectedPanel: string) {
    return panels.map((panel) =>
      this._renderPanel(panel, panel.url_path === selectedPanel)
    );
  }

  private _renderPanel(panel: PanelInfo, isSelected: boolean) {
    const title = getPanelTitle(this._i18n.localize, panel);
    const urlPath = panel.url_path;
    const icon = getPanelIcon(panel);
    const iconPath = getPanelIconPath(panel);

    return html`
      <ha-list-item-button
        .href=${`/${urlPath}`}
        id="sidebar-panel-${urlPath}"
        class=${classMap({ selected: isSelected })}
      >
        ${
          iconPath
            ? html`<ha-svg-icon slot="start" .path=${iconPath}></ha-svg-icon>`
            : html`<ha-icon slot="start" .icon=${icon}></ha-icon>`
        }
        <span class="item-text" slot="headline">${title}</span>
        ${
          // The companion apps have no tabs
          isSelected &&
          this.alwaysExpand &&
          panel.component_name === APP_PANEL &&
          !this._config.auth.external
            ? html`
                <ha-icon-button
                  slot="end"
                  .label=${this._i18n.localize("ui.common.open_in_new_tab")}
                  .path=${mdiOpenInNew}
                  .href=${`/${urlPath}?${createQueryString(
                    { kiosk: true },
                    appPanelQueryParamConfig
                  )}`}
                  target="_blank"
                ></ha-icon-button>
              `
            : nothing
        }
      </ha-list-item-button>
      ${
        !this.alwaysExpand && title
          ? this._renderToolTip(`sidebar-panel-${urlPath}`, title)
          : nothing
      }
    `;
  }

  private _renderSpacer() {
    return html`<div class="spacer" disabled></div>`;
  }

  private get _configBadgeCount(): number {
    return (
      this._updatesCount + this._issuesCount + (this._restartRequired ? 1 : 0)
    );
  }

  private _renderConfiguration(selectedPanel: string) {
    if (!this._config.user?.is_admin) {
      return nothing;
    }
    const isSelected = selectedPanel === "config";
    return html`
      <ha-list-item-button
        class="configuration ${classMap({ selected: isSelected })}"
        href="/config"
        id="sidebar-config"
      >
        <ha-svg-icon slot="start" .path=${mdiCog}></ha-svg-icon>
        ${
          this._configBadgeCount > 0
            ? html`
                <span class="badge" slot="start">
                  ${this._configBadgeCount}
                </span>
              `
            : nothing
        }
        <span class="item-text" slot="headline"
          >${this._i18n.localize("panel.config")}</span
        >
        ${
          this._configBadgeCount > 0
            ? html`
                <span class="badge" slot="end">${this._configBadgeCount}</span>
              `
            : nothing
        }
      </ha-list-item-button>
      ${
        !this.alwaysExpand
          ? this._renderToolTip(
              "sidebar-config",
              this._i18n.localize("panel.config")
            )
          : nothing
      }
    `;
  }

  private _renderNotifications() {
    const notificationCount = this._notifications
      ? this._notifications.length
      : 0;

    return html`
      <ha-list-item-button
        class="notifications"
        @click=${this._handleShowNotificationDrawer}
        id="sidebar-notifications"
      >
        <ha-svg-icon slot="start" .path=${mdiBell}></ha-svg-icon>
        ${
          notificationCount > 0
            ? html`
                <span class="badge" slot="start"> ${notificationCount} </span>
              `
            : nothing
        }
        <span class="item-text" slot="headline"
          >${this._i18n.localize("ui.notification_drawer.title")}</span
        >
        ${
          notificationCount > 0
            ? html`<span class="badge" slot="end">${notificationCount}</span>`
            : nothing
        }
      </ha-list-item-button>
      ${
        !this.alwaysExpand
          ? this._renderToolTip(
              "sidebar-notifications",
              this._i18n.localize("ui.notification_drawer.title")
            )
          : nothing
      }
    `;
  }

  private _renderUserItem(selectedPanel: string) {
    const isRTL = computeRTL(
      this._i18n.language,
      this._i18n.translationMetadata.translations
    );
    const isSelected = selectedPanel === "profile";

    return html`
      <ha-list-item-button
        href="/profile"
        id="sidebar-profile"
        class=${classMap({
          user: true,
          selected: isSelected,
          rtl: isRTL,
        })}
      >
        <ha-user-badge slot="start" .user=${this._config.user}></ha-user-badge>
        <span class="item-text" slot="headline"
          >${this._config.user ? this._config.user.name : nothing}</span
        >
      </ha-list-item-button>
      ${
        !this.alwaysExpand && this._config.user
          ? this._renderToolTip("sidebar-profile", this._config.user.name)
          : nothing
      }
    `;
  }

  private _renderExternalConfiguration() {
    if (!this._config.auth.external?.config.hasSettingsScreen) {
      return nothing;
    }
    return html`
      <ha-list-item-button
        @click=${this._handleExternalAppConfiguration}
        id="sidebar-external-config"
      >
        <ha-svg-icon slot="start" .path=${mdiCellphoneCog}></ha-svg-icon>
        <span class="item-text" slot="headline">
          ${this._i18n.localize("ui.sidebar.external_app_configuration")}
        </span>
      </ha-list-item-button>
      ${
        !this.alwaysExpand
          ? this._renderToolTip(
              "sidebar-external-config",
              this._i18n.localize("ui.sidebar.external_app_configuration")
            )
          : nothing
      }
    `;
  }

  private _renderToolTip(id: string, text: string) {
    if (isMobileClient) {
      return nothing;
    }

    return html`<ha-tooltip
      for=${id}
      show-delay="0"
      hide-delay="0"
      placement="right"
    >
      ${text}
    </ha-tooltip>`;
  }

  private _handleExternalAppConfiguration(ev: Event) {
    ev.preventDefault();
    this._config.auth.external!.fireMessage({
      type: "config_screen/show",
    });
  }

  private _handleAction(ev: ActionHandlerEvent) {
    if (ev.detail.action !== "hold") {
      return;
    }

    showEditSidebarDialog(this);
  }

  private _handleShowNotificationDrawer() {
    fireEvent(this, "hass-show-notifications");
  }

  private _toggleSidebar(ev: ActionHandlerEvent) {
    if (ev.detail.action !== "tap") {
      return;
    }
    fireEvent(this, "hass-toggle-menu");
  }

  static get styles() {
    return [
      ...super.styles,
      haStyleScrollbar,
      css`
        :host {
          overflow: visible;
          height: 100%;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          overscroll-behavior: contain;
          user-select: none;
          background-color: var(--sidebar-background-color);
          width: 100%;
          box-sizing: border-box;
          padding-bottom: var(--safe-area-inset-bottom, 0px);
        }
        .menu {
          height: calc(var(--header-height) + var(--safe-area-inset-top, 0px));
          box-sizing: border-box;
          display: flex;
          padding: 0 var(--ha-space-1);
          border-bottom: 1px solid transparent;
          white-space: nowrap;
          font-weight: var(--ha-font-weight-normal);
          color: var(
            --sidebar-menu-button-text-color,
            var(--primary-text-color)
          );
          border-bottom: 1px solid var(--divider-color);
          background-color: var(
            --sidebar-menu-button-background-color,
            inherit
          );
          font-size: var(--ha-font-size-xl);
          align-items: center;
          overflow: hidden;
          width: calc(56px + var(--safe-area-inset-left, 0px));
          padding-left: calc(
            var(--ha-space-1) + var(--safe-area-inset-left, 0px)
          );
          padding-inline-start: calc(
            var(--ha-space-1) + var(--safe-area-inset-left, 0px)
          );
          padding-inline-end: initial;
          padding-top: var(--safe-area-inset-top, 0px);
          transition: width var(--ha-animation-duration-normal) ease;
        }
        :host([expanded]) .menu {
          width: calc(
            var(--ha-sidebar-expanded-width, 256px) +
              var(--safe-area-inset-left, 0px)
          );
        }
        :host([narrow][expanded]) .menu {
          width: 100%;
        }
        .menu ha-icon-button {
          color: var(--sidebar-icon-color);
        }
        .title {
          margin-left: 3px;
          margin-inline-start: 3px;
          margin-inline-end: initial;
          flex: 1;
          min-width: 0;
          max-width: 0;
          opacity: 0;
          transition:
            max-width var(--ha-animation-duration-normal) ease,
            opacity var(--ha-animation-duration-normal) ease;
        }
        :host([narrow]) .title {
          margin: 0;
          padding: 0 var(--ha-space-4);
        }
        :host([expanded]) .title {
          max-width: 100%;
          opacity: 1;
          transition-delay: 0ms, 80ms;
        }

        .panels-list {
          display: flex;
          flex-direction: column;
          min-height: 0;
          flex: 1;
        }

        ha-fade-in {
          padding: var(--ha-space-1) 0;
          box-sizing: border-box;
          display: flex;
          justify-content: center;
          align-items: center;
          min-height: 0;
          flex: 1;
        }

        ha-list-nav {
          overflow-x: hidden;
          margin-left: var(--safe-area-inset-left, 0px);
          margin-block: var(--ha-space-2);
        }

        .wrapper {
          position: relative;
          display: flex;
          flex-direction: column;
          min-height: 0;
          flex: 1;
        }
        ha-list-nav.before-spacer {
          padding-bottom: 0;
        }
        ha-list-nav.after-spacer {
          padding-top: 0;
          min-height: fit-content;
        }

        ha-list-item-button {
          flex-shrink: 0;
          margin: 0 0 var(--ha-space-1);
          margin-inline-start: var(--ha-space-1);
          border-radius: var(--ha-border-radius-sm);
          --ha-row-item-min-height: var(--ha-space-10);
          --ha-row-item-padding-block: 0;
          --ha-row-item-padding-inline: var(--ha-space-3);
          width: var(--ha-space-12);
          position: relative;
          overflow: clip;
          transition: width var(--ha-animation-duration-normal) ease;
        }
        ha-list-item-button::part(headline) {
          color: var(--sidebar-text-color);
        }
        :host([expanded]) ha-list-item-button {
          width: var(--ha-sidebar-expanded-item-width, 248px);
        }
        :host([narrow][expanded]) ha-list-item-button {
          width: calc(240px - var(--safe-area-inset-left, 0px));
        }

        ha-list-item-button.selected::part(headline) {
          color: var(--sidebar-selected-icon-color);
        }
        ha-list-item-button.selected::before {
          border-radius: var(--ha-border-radius-sm);
          position: absolute;
          top: 0;
          right: 0;
          bottom: 0;
          left: 0;
          pointer-events: none;
          content: "";
          transition: opacity 15ms linear;
          will-change: opacity;
          background-color: var(--sidebar-selected-icon-color);
          opacity: var(--dark-divider-opacity);
        }

        ha-icon-button[slot="end"] {
          --ha-icon-button-size: var(--ha-space-10);
          --mdc-icon-size: 18px;
          margin-inline-end: calc(-1 * var(--ha-space-3));
          color: var(--sidebar-selected-icon-color);
          transform: scaleX(var(--scale-direction));
        }

        ha-icon[slot="start"],
        ha-svg-icon[slot="start"] {
          width: var(--ha-space-6);
          flex-shrink: 0;
          color: var(--sidebar-icon-color);
        }

        ha-list-item-button.selected ha-svg-icon[slot="start"],
        ha-list-item-button.selected ha-icon[slot="start"] {
          color: var(--sidebar-selected-icon-color);
        }

        ha-list-item-button .item-text {
          display: block;
          max-width: 0;
          opacity: 0;
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-medium);
          transition:
            max-width var(--ha-animation-duration-normal) ease,
            opacity var(--ha-animation-duration-normal) ease;
        }
        :host([expanded]) ha-list-item-button .item-text {
          max-width: 100%;
          opacity: 1;
          transition-delay: 0ms, 80ms;
          display: block;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .badge {
          display: flex;
          justify-content: center;
          align-items: center;
          min-width: var(--ha-space-2);
          border-radius: var(--ha-border-radius-xl);
          font-weight: var(--ha-font-weight-normal);
          line-height: normal;
          background-color: var(--accent-color);
          padding: 2px 6px;
          color: var(--text-accent-color, var(--text-primary-color));
          transition:
            opacity var(--ha-animation-duration-normal) ease,
            transform var(--ha-animation-duration-normal) ease;
        }

        ha-svg-icon + .badge {
          position: absolute;
          top: var(--ha-space-1);
          left: 26px;
          border-radius: var(--ha-border-radius-md);
          font-size: 0.65em;
          line-height: var(--ha-line-height-expanded);
          padding: 0 var(--ha-space-1);
        }
        :host([expanded]) .badge[slot="start"],
        :host(:not([expanded])) .badge[slot="end"] {
          opacity: 0;
          transform: scale(0.8);
          pointer-events: none;
        }

        /* Keep the rounded-square avatar clear of the row edges and
           centered in the collapsed item: 8px + 32px + 8px = 48px */
        ha-user-badge {
          width: var(--ha-space-8);
          height: var(--ha-space-8);
          flex-shrink: 0;
        }

        ha-list-item-button.user {
          --ha-row-item-padding-inline: var(--ha-space-2) 0;
          /* Line the name up with the other items: 8px + 32px + 12px matches
             their 12px + 24px + 16px */
          --ha-row-item-gap: var(--ha-space-3);
        }

        .spacer {
          margin-top: auto;
          pointer-events: none;
        }

        .menu ha-icon-button {
          transform: scaleX(var(--scale-direction));
        }

        @media (prefers-reduced-motion: reduce) {
          .menu,
          ha-list-item-button,
          ha-list-item-button .item-text,
          .title {
            transition: 1ms;
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-sidebar": HaSidebar;
  }
}
