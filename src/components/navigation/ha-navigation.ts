import type { ContextType } from "@lit/context";
import {
  mdiBell,
  mdiDotsHorizontal,
  mdiMagnify,
  mdiMessageProcessingOutline,
} from "@mdi/js";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import { computeRTL } from "../../common/util/compute_rtl";
import {
  configContext,
  connectionContext,
  entitiesContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../data/context";
import type { SidebarFrontendUserData } from "../../data/frontend";
import { subscribeFrontendUserData } from "../../data/frontend";
import type { NavigationDestination } from "../../data/navigation";
import {
  computeNavigationDestinations,
  computePinIds,
  findActiveDestination,
  resolvePins,
} from "../../data/navigation";
import { getDefaultPanelUrlPath } from "../../data/panel";
import { subscribeNotifications } from "../../data/persistent_notification";
import { subscribeRepairsIssueRegistry } from "../../data/repairs";
import type { UpdateEntity } from "../../data/update";
import { updateCanInstall } from "../../data/update";
import { showQuickBar } from "../../dialogs/quick-bar/show-dialog-quick-bar";
import { showVoiceCommandDialog } from "../../dialogs/voice-command-dialog/show-ha-voice-command-dialog";
import { mdiHomeAssistant } from "../../resources/home-assistant-logo-svg";
import type { HomeAssistant, Route } from "../../types";
import { isMobileClient } from "../../util/is_mobile";
import "../ha-icon";
import "../ha-ripple";
import "../ha-svg-icon";
import "../ha-tooltip";
import "../user/ha-user-badge";

/** How many pins the mobile bottom bar shows, next to Search and the Library. */
const BAR_PIN_COUNT = 3;

export const LIBRARY_PATH = "/library";

const countInstallableUpdates = (
  states: HomeAssistant["states"],
  entities: HomeAssistant["entities"] | undefined
) => {
  let count = 0;
  for (const entityId of Object.keys(states)) {
    if (
      entityId.startsWith("update.") &&
      !entities?.[entityId]?.hidden &&
      updateCanInstall(states[entityId] as UpdateEntity)
    ) {
      count++;
    }
  }
  return count;
};

/**
 * The app navigation: a rail of pins on wide screens and a bottom bar on
 * narrow screens. Every other page is one tap away in the Library.
 */
@customElement("ha-navigation")
export class HaNavigation extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public route?: Route;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection?: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui?: ContextType<typeof uiContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config?: ContextType<typeof configContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  // Only read while counting updates, so it never triggers a render itself.
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: HomeAssistant["entities"];

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HomeAssistant["states"], number>({
    transformer: function (this: HaNavigation, states) {
      return states ? countInstallableUpdates(states, this._entities) : 0;
    },
  })
  private _updatesCount = 0;

  @state() private _sidebar?: SidebarFrontendUserData | null;

  @state() private _notificationsCount = 0;

  @state() private _issuesCount = 0;

  private _unsubs: (UnsubscribeFunc | Promise<UnsubscribeFunc>)[] = [];

  private _subscribedConnection?: ContextType<
    typeof connectionContext
  >["connection"];

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._subscribe();
    }
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (
      (changedProps.has("_connection") || changedProps.has("_config")) &&
      this._connection?.connection !== this._subscribedConnection
    ) {
      this._subscribe();
    }
  }

  private _subscribe() {
    this._unsubscribe();
    const connection = this._connection?.connection;
    if (!connection || !this._config) {
      return;
    }
    this._subscribedConnection = connection;
    this._unsubs.push(
      subscribeFrontendUserData(connection, "sidebar", ({ value }) => {
        this._sidebar = value ?? this._legacySidebar();
      }),
      subscribeNotifications(connection, (notifications) => {
        this._notificationsCount = notifications.length;
      })
    );
    if (this._config.user?.is_admin) {
      this._unsubs.push(
        subscribeRepairsIssueRegistry(connection, (repairs) => {
          this._issuesCount = repairs.issues.filter(
            (issue) => !issue.ignored
          ).length;
        })
      );
    }
  }

  private _unsubscribe() {
    while (this._unsubs.length) {
      const unsub = this._unsubs.pop()!;
      if (unsub instanceof Promise) {
        unsub.then((unsubFunc) => unsubFunc());
      } else {
        unsub();
      }
    }
    this._subscribedConnection = undefined;
  }

  /** Sidebar settings saved in this browser before they moved to user data. */
  private _legacySidebar(): SidebarFrontendUserData | null {
    try {
      const panelOrder = localStorage.getItem("sidebarPanelOrder");
      const hiddenPanels = localStorage.getItem("sidebarHiddenPanels");
      if (!panelOrder && !hiddenPanels) {
        return null;
      }
      return {
        panelOrder: panelOrder ? JSON.parse(panelOrder) : undefined,
        hiddenPanels: hiddenPanels ? JSON.parse(hiddenPanels) : undefined,
      };
    } catch (_err) {
      return null;
    }
  }

  protected render() {
    if (!this._ui || !this._config || !this._i18n) {
      return nothing;
    }

    const landing = getDefaultPanelUrlPath({
      panels: this._ui.panels,
      userData: this._config.userData,
      systemData: this._config.systemData,
    });

    const destinations = computeNavigationDestinations(
      this._ui.panels,
      landing,
      this._config.config,
      this._i18n.localize,
      this._i18n.locale
    );

    // Wait for the pins before drawing them, so they don't jump around.
    const pins =
      this._sidebar === undefined
        ? []
        : resolvePins(
            destinations,
            landing,
            computePinIds(
              this._ui.panels,
              landing,
              this._sidebar,
              this._i18n.locale
            )
          );

    const path = this.route?.path ?? "";
    const onLibrary = path === LIBRARY_PATH;
    const active = onLibrary
      ? undefined
      : findActiveDestination(pins, path)?.id;

    const attentionCount = this._updatesCount + this._issuesCount;

    return this.narrow
      ? this._renderBar(pins, active, onLibrary, attentionCount)
      : this._renderRail(pins, active, onLibrary, attentionCount, landing);
  }

  private _renderRail(
    pins: NavigationDestination[],
    active: string | undefined,
    onLibrary: boolean,
    attentionCount: number,
    landing: string
  ): TemplateResult {
    const localize = this._i18n!.localize;
    const user = this._config!.user;
    const placement = computeRTL(
      this._i18n!.language,
      this._i18n!.translationMetadata.translations
    )
      ? "left"
      : "right";
    const hasAssist = isComponentLoaded(this._config!.config, "conversation");

    return html`
      <nav class="rail" aria-label=${localize("ui.navigation.label")}>
        <div class="band top">
          <a
            class="item logo"
            id="nav-home"
            href=${`/${landing}`}
            aria-label=${localize("ui.navigation.home")}
          >
            <ha-svg-icon .path=${mdiHomeAssistant}></ha-svg-icon>
          </a>
          ${this._renderTooltip("nav-home", localize("ui.navigation.home"), placement)}
          <button
            class="item"
            id="nav-search"
            type="button"
            aria-label=${localize("ui.navigation.search")}
            @click=${this._showSearch}
          >
            <ha-ripple></ha-ripple>
            <ha-svg-icon .path=${mdiMagnify}></ha-svg-icon>
          </button>
          ${this._renderTooltip("nav-search", localize("ui.navigation.search"), placement)}
          ${
            hasAssist
              ? html`
                  <button
                    class="item"
                    id="nav-assist"
                    type="button"
                    aria-label=${localize("ui.navigation.assist")}
                    @click=${this._showAssist}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-svg-icon
                      .path=${mdiMessageProcessingOutline}
                    ></ha-svg-icon>
                  </button>
                  ${this._renderTooltip("nav-assist", localize("ui.navigation.assist"), placement)}
                `
              : nothing
          }
        </div>
        <div class="band pins">
          ${pins.map(
            (pin) => html`
              ${this._renderPin(pin, pin.id === active, false)}
              ${this._renderTooltip(`nav-pin-${pin.id}`, pin.title, placement)}
            `
          )}
          ${this._renderLibraryItem(onLibrary, attentionCount, false)}
          ${this._renderTooltip("nav-library", localize("ui.navigation.library"), placement)}
        </div>
        <div class="band bottom">
          <button
            class="item"
            id="nav-notifications"
            type="button"
            aria-label=${localize("ui.notification_drawer.title")}
            @click=${this._showNotifications}
          >
            <ha-ripple></ha-ripple>
            <ha-svg-icon .path=${mdiBell}></ha-svg-icon>
            ${
              this._notificationsCount
                ? html`<span class="badge">${this._notificationsCount}</span>`
                : nothing
            }
          </button>
          ${this._renderTooltip("nav-notifications", localize("ui.notification_drawer.title"), placement)}
          <a
            class=${classMap({
              item: true,
              account: true,
              selected: this._ui!.panelUrl === "profile",
            })}
            id="nav-profile"
            href="/profile"
            aria-label=${localize("panel.profile")}
          >
            <ha-user-badge .user=${user}></ha-user-badge>
          </a>
          ${user ? this._renderTooltip("nav-profile", user.name, placement) : nothing}
        </div>
      </nav>
    `;
  }

  private _renderBar(
    pins: NavigationDestination[],
    active: string | undefined,
    onLibrary: boolean,
    attentionCount: number
  ): TemplateResult {
    const localize = this._i18n!.localize;
    return html`
      <nav class="bar" aria-label=${localize("ui.navigation.label")}>
        ${pins
          .slice(0, BAR_PIN_COUNT)
          .map((pin) => this._renderPin(pin, pin.id === active, true))}
        <button
          class="item"
          type="button"
          aria-label=${localize("ui.navigation.search")}
          @click=${this._showSearch}
        >
          <ha-ripple></ha-ripple>
          <ha-svg-icon .path=${mdiMagnify}></ha-svg-icon>
          <span class="label">${localize("ui.navigation.search")}</span>
        </button>
        ${this._renderLibraryItem(
          onLibrary,
          attentionCount + this._notificationsCount,
          true
        )}
      </nav>
    `;
  }

  private _renderPin(
    pin: NavigationDestination,
    selected: boolean,
    withLabel: boolean
  ) {
    return html`
      <a
        class=${classMap({ item: true, selected })}
        id="nav-pin-${pin.id}"
        href=${pin.path}
        aria-label=${pin.title}
        aria-current=${ifDefined(selected ? "page" : undefined)}
      >
        <ha-ripple></ha-ripple>
        ${
          pin.iconPath
            ? html`<ha-svg-icon .path=${pin.iconPath}></ha-svg-icon>`
            : html`<ha-icon .icon=${pin.icon}></ha-icon>`
        }
        ${withLabel ? html`<span class="label">${pin.title}</span>` : nothing}
      </a>
    `;
  }

  private _renderLibraryItem(
    selected: boolean,
    badge: number,
    withLabel: boolean
  ) {
    const label = this._i18n!.localize("ui.navigation.library");
    return html`
      <a
        class=${classMap({ item: true, library: true, selected })}
        id="nav-library"
        href=${LIBRARY_PATH}
        aria-label=${label}
        aria-current=${ifDefined(selected ? "page" : undefined)}
      >
        <ha-ripple></ha-ripple>
        <ha-svg-icon .path=${mdiDotsHorizontal}></ha-svg-icon>
        ${badge ? html`<span class="badge">${badge}</span>` : nothing}
        ${withLabel ? html`<span class="label">${label}</span>` : nothing}
      </a>
    `;
  }

  private _renderTooltip(id: string, text: string, placement: string) {
    if (isMobileClient) {
      return nothing;
    }
    return html`<ha-tooltip
      for=${id}
      show-delay="0"
      hide-delay="0"
      placement=${placement}
      >${text}</ha-tooltip
    >`;
  }

  private _showSearch() {
    showQuickBar(this, { showHint: this._ui?.enableShortcuts });
  }

  private _showAssist() {
    showVoiceCommandDialog(this, this._config!, { pipeline_id: "last_used" });
  }

  private _showNotifications() {
    fireEvent(this, "hass-show-notifications");
  }

  static styles = css`
    :host {
      display: block;
      user-select: none;
      background-color: var(--sidebar-background-color);
      color: var(--sidebar-icon-color);
    }
    nav {
      box-sizing: border-box;
      display: flex;
      height: 100%;
    }
    .rail {
      flex-direction: column;
      align-items: center;
      border-inline-end: 1px solid var(--divider-color);
      padding-block: calc(var(--ha-space-3) + var(--safe-area-inset-top, 0px))
        calc(var(--ha-space-3) + var(--safe-area-inset-bottom, 0px));
      padding-inline-start: var(--safe-area-inset-left, 0px);
      gap: var(--ha-space-4);
    }
    .band {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--ha-space-1);
    }
    .band.pins {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      scrollbar-width: none;
      justify-content: safe center;
      width: 100%;
    }
    .item {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      flex: none;
      box-sizing: border-box;
      width: var(--ha-space-12);
      height: var(--ha-space-12);
      padding: 0;
      border: none;
      border-radius: var(--ha-border-radius-lg);
      background: none;
      color: inherit;
      font: inherit;
      text-decoration: none;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
      --ha-ripple-color: var(--sidebar-selected-icon-color);
    }
    .item:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: -2px;
    }
    .item.selected {
      color: var(--sidebar-selected-icon-color);
    }
    .item.selected::before {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background-color: var(--sidebar-selected-icon-color);
      opacity: var(--dark-divider-opacity, 0.12);
      pointer-events: none;
    }
    .item.logo {
      color: var(--primary-color);
    }
    .item.logo ha-svg-icon {
      --mdc-icon-size: 32px;
    }
    .item.account ha-user-badge {
      width: var(--ha-space-8);
      height: var(--ha-space-8);
    }
    .badge {
      position: absolute;
      top: var(--ha-space-1);
      inset-inline-end: var(--ha-space-1);
      min-width: var(--ha-space-4);
      box-sizing: border-box;
      padding: 0 var(--ha-space-1);
      border-radius: var(--ha-border-radius-pill);
      background-color: var(--accent-color);
      color: var(--text-accent-color, var(--text-primary-color));
      font-size: var(--ha-font-size-xs);
      font-weight: var(--ha-font-weight-medium);
      line-height: var(--ha-space-4);
      text-align: center;
    }

    .bar {
      align-items: stretch;
      padding-bottom: var(--safe-area-inset-bottom, 0px);
      padding-inline: var(--safe-area-inset-left, 0px)
        var(--safe-area-inset-right, 0px);
      border-top: 1px solid var(--divider-color);
    }
    .bar .item {
      flex: 1;
      min-width: 0;
      width: auto;
      height: auto;
      flex-direction: column;
      gap: 2px;
      border-radius: 0;
    }
    .bar .item.selected::before {
      display: none;
    }
    .bar .badge {
      top: var(--ha-space-1);
      inset-inline-end: calc(50% - var(--ha-space-6));
    }
    .label {
      max-width: 100%;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      font-size: var(--ha-font-size-xs);
      font-weight: var(--ha-font-weight-medium);
      color: var(--sidebar-text-color);
    }
    .item.selected .label {
      color: var(--sidebar-selected-icon-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-navigation": HaNavigation;
  }
}
