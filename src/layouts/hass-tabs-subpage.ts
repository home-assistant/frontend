import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import {
  customElement,
  eventOptions,
  property,
  query,
  state,
} from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import memoizeOne from "memoize-one";
import { canShowPage } from "../common/config/can_show_page";
import { consume } from "../common/decorators/consume";
import { restoreScroll } from "../common/decorators/restore-scroll";
import type { HASSDomTargetEvent } from "../common/dom/fire_event";
import { isNavigationClick } from "../common/dom/is-navigation-click";
import { getHistoryState, navigate } from "../common/navigate";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../common/translations/localize";
import { sanitizeNavigationPath } from "../common/url/sanitize-navigation-path";
import "../components/ha-icon-button-arrow-prev";
import "../components/ha-svg-icon";
import "../components/ha-tab";
import "../components/ha-tab-group";
import "../components/ha-tab-group-tab";
import {
  configContext,
  entitiesContext,
  internationalizationContext,
  narrowViewportContext,
  backToSettingsOverviewContext,
} from "../data/context";
import type { CoreFrontendUserData } from "../data/frontend";
import { haStyleScrollbar } from "../resources/styles";
import type { HomeAssistant, Route } from "../types";
import {
  hidesBackToSettingsOverview,
  handleBackClick,
} from "./back-navigation";

const normalizePathname = (pathname: string): string =>
  pathname.endsWith("/") && pathname.length > 1
    ? pathname.slice(0, -1)
    : pathname;

export interface PageNavigation {
  path: string;
  translationKey?: string;
  component?: string | string[];
  name?: string;
  core?: boolean;
  /** Hide from non-admin users in filtered navigation and quick bar. */
  adminOnly?: boolean;
  iconPath?: string;
  iconSecondaryPath?: string;
  iconViewBox?: string;
  description?: string;
  iconColor?: string;
  // Shown next to the name of the tab
  badge?: string;
  info?: any;
  filter?: (hass: Pick<HomeAssistant, "entities">) => boolean;
}

@customElement("hass-tabs-subpage")
export class HassTabsSubpage extends LitElement {
  // Unread, kept for callers that still pass it until they move to contexts
  @property({ attribute: false }) public hass?: HomeAssistant;

  @property({ type: String, attribute: "back-path" }) public backPath?: string;

  @property({ attribute: false }) public backCallback?: () => void;

  @property({ type: Boolean, attribute: "main-page" }) public mainPage = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public tabs!: PageNavigation[];

  @state()
  @consume({ context: narrowViewportContext, subscribe: true })
  private _narrow = false;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: backToSettingsOverviewContext, subscribe: true })
  private _backToSettingsOverview?: boolean;

  @property({ type: Boolean, reflect: true, attribute: "is-wide" })
  public isWide = false;

  @property({ type: Boolean }) public pane = false;

  /**
   * Do we need to add padding for a fab.
   * @type {Boolean}
   */
  @property({ type: Boolean, attribute: "has-fab" }) public hasFab = false;

  /**
   * Whether tabs are shown (2 or more tabs visible). On narrow screens they
   * are shown as a row under the toolbar.
   * @type {Boolean}
   */
  @property({ type: Boolean, attribute: "show-tabs", reflect: true })
  public showTabs = false;

  @state() private _activeTab?: PageNavigation;

  @state() private _hasCustomHeader = false;

  @state() private _hasCustomToolbar = false;

  @query(".content") private _content?: HTMLDivElement;

  // @ts-ignore
  @restoreScroll(".content") private _savedScrollPos?: number;

  private _shownTabs = memoizeOne(
    (
      tabs: PageNavigation[],
      _components: string[],
      _userData: CoreFrontendUserData | undefined,
      entities: ContextType<typeof entitiesContext>
    ) =>
      tabs.filter((page) =>
        canShowPage({ ...this._hassConfig, entities }, page)
      )
  );

  private _renderTabs = memoizeOne(
    (
      shownTabs: PageNavigation[],
      activeTab: PageNavigation | undefined,
      localize: LocalizeFunc
    ) =>
      shownTabs.map(
        (page) => html`
          <a
            href=${page.path}
            aria-current=${ifDefined(
              page.path === activeTab?.path ? "page" : undefined
            )}
            @click=${this._tabClicked}
          >
            <ha-tab
              .active=${page.path === activeTab?.path}
              .badge=${page.badge}
              .name=${this._tabName(page, localize)}
            >
              ${
                page.iconPath
                  ? html`<ha-svg-icon
                      slot="icon"
                      .path=${page.iconPath}
                    ></ha-svg-icon>`
                  : ""
              }
            </ha-tab>
          </a>
        `
      )
  );

  private _renderTabRow = memoizeOne(
    (
      shownTabs: PageNavigation[],
      activeTab: PageNavigation | undefined,
      localize: LocalizeFunc
    ) => html`
      <ha-tab-group
        class="tab-row"
        activation="manual"
        without-scroll-controls
        @wa-tab-show=${this._tabShown}
      >
        ${shownTabs.map(
          (page) => html`
            <ha-tab-group-tab
              slot="nav"
              .panel=${page.path}
              .active=${page.path === activeTab?.path}
            >
              <a href=${page.path} tabindex="-1" @click=${this._tabRowClicked}>
                ${this._tabName(page, localize)}
                ${
                  page.badge
                    ? html`<span class="badge">${page.badge}</span>`
                    : nothing
                }
              </a>
            </ha-tab-group-tab>
          `
        )}
      </ha-tab-group>
    `
  );

  private _getShownTabs() {
    return this._shownTabs(
      this.tabs,
      this._hassConfig.config.components,
      this._hassConfig.userData,
      this._entities
    );
  }

  public willUpdate(changedProperties: PropertyValues<this>) {
    this.toggleAttribute("narrow", this._narrow);

    if (changedProperties.has("route") || changedProperties.has("tabs")) {
      const currentPath = `${this.route.prefix}${this.route.path}`;
      this._activeTab = this.tabs.find((tab) =>
        this._isActiveTabPath(tab.path, currentPath)
      );
    }
    this.showTabs = this._getShownTabs().length > 1;
    super.willUpdate(changedProperties);
  }

  protected render(): TemplateResult {
    const localize = this._i18n.localize;
    const shownTabs = this._getShownTabs();
    const tabRow = this.showTabs && this._narrow;
    // The page heading: the active tab when there are tabs, otherwise the one
    // page. On narrow screens the toolbar shows it, as the tab row has no room
    // for a title.
    const headingTab = this.showTabs ? this._activeTab : shownTabs[0];
    const heading = headingTab ? this._tabName(headingTab, localize) : "";
    const visibleHeading = !this.showTabs || this._narrow ? heading : "";
    const hiddenHeading =
      (this.showTabs && !this._narrow) ||
      this._hasCustomHeader ||
      this._hasCustomToolbar
        ? heading
        : undefined;
    const backPath = sanitizeNavigationPath(this.backPath);

    return html`
      <div
        class="toolbar ${classMap({
          narrow: this._narrow,
          "has-tab-row": tabRow,
        })}"
      >
        <slot name="toolbar" @slotchange=${this._toolbarSlotChanged}>
          <div class="toolbar-content">
            ${
              this.mainPage ||
              (!backPath && getHistoryState()?.root) ||
              hidesBackToSettingsOverview(
                this._backToSettingsOverview,
                backPath
              )
                ? nothing
                : html`
                    <ha-icon-button-arrow-prev
                      .href=${backPath}
                      @click=${this._backTapped}
                    ></ha-icon-button-arrow-prev>
                  `
            }
            ${
              this._narrow || !this.showTabs
                ? html`<div class="main-title">
                    <slot name="header" @slotchange=${this._headerSlotChanged}
                      >${
                        visibleHeading ? html`<h1>${visibleHeading}</h1>` : ""
                      }</slot
                    >
                  </div>`
                : ""
            }
            ${
              this.showTabs && !this._narrow
                ? html`<nav
                    id="tabbar"
                    aria-label=${localize("ui.common.subpage_tabs")}
                  >
                    ${this._renderTabs(shownTabs, this._activeTab, localize)}
                  </nav>`
                : ""
            }
            <div id="toolbar-icon">
              <slot name="toolbar-icon"></slot>
            </div>
          </div>
        </slot>
      </div>
      ${
        tabRow
          ? this._renderTabRow(shownTabs, this._activeTab, localize)
          : nothing
      }
      <div class="container">
        ${
          this.pane
            ? html`<div class="pane">
                <div class="shadow-container"></div>
                <div class="ha-scrollbar">
                  <slot name="pane"></slot>
                </div>
              </div>`
            : nothing
        }
        <div class="content ha-scrollbar" @scroll=${this._saveScrollPos}>
          ${
            hiddenHeading
              ? html`<h1 class="visually-hidden">${hiddenHeading}</h1>`
              : nothing
          }
          <slot></slot>
          ${this.hasFab ? html`<div class="fab-bottom-space"></div>` : nothing}
        </div>
      </div>
      <div id="fab">
        <slot name="fab"></slot>
      </div>
    `;
  }

  @eventOptions({ passive: true })
  private _saveScrollPos(e: HASSDomTargetEvent<HTMLDivElement>) {
    this._savedScrollPos = (e.target as HTMLDivElement).scrollTop;
  }

  public focusContentScroller() {
    if (!this._content) {
      return;
    }

    this._content.style.outline = "none";
    this._content.focus({ preventScroll: true });
  }

  private _headerSlotChanged(ev: Event): void {
    if (ev.target !== ev.currentTarget) {
      return;
    }
    this._hasCustomHeader =
      (ev.target as HTMLSlotElement).assignedNodes().length > 0;
  }

  // slotchange bubbles, so nested slots also land here
  private _toolbarSlotChanged(ev: Event): void {
    if (ev.target !== ev.currentTarget) {
      return;
    }
    this._hasCustomToolbar =
      (ev.target as HTMLSlotElement).assignedNodes().length > 0;
  }

  private _tabName(
    page: PageNavigation,
    localize: LocalizeFunc
  ): string | undefined {
    return (
      (page.translationKey && localize(page.translationKey as LocalizeKeys)) ||
      page.name
    );
  }

  private _backTapped(ev: MouseEvent): void {
    handleBackClick(ev, this.backPath, this.backCallback);
  }

  private _isActiveTabPath(tabPath: string, currentPath: string): boolean {
    try {
      const tabUrl = new URL(tabPath, window.location.origin);
      const currentUrl = new URL(currentPath, window.location.origin);

      const tabPathname = normalizePathname(tabUrl.pathname);
      const currentPathname = normalizePathname(currentUrl.pathname);

      if (
        currentPathname === tabPathname ||
        currentPathname.startsWith(`${tabPathname}/`)
      ) {
        return true;
      }

      return false;
    } catch (_err) {
      return currentPath === tabPath || currentPath.startsWith(`${tabPath}/`);
    }
  }

  private async _tabClicked(ev: MouseEvent): Promise<void> {
    const href = isNavigationClick(ev);
    if (!href) {
      return;
    }

    await navigate(href, { replace: true });
  }

  // Plain clicks are left to the tab group, which ignores the click that ends a
  // drag scroll. Other clicks keep the browser's link behavior.
  private _tabRowClicked(ev: MouseEvent): void {
    const href = isNavigationClick(ev);
    if (!href) {
      ev.stopPropagation();
      return;
    }
    // Without a matching tab the group marks the first tab active, so it
    // would not fire wa-tab-show for it.
    if (!this._activeTab) {
      ev.stopPropagation();
      navigate(href, { replace: true });
    }
  }

  // Click and keyboard activation in the tab row
  private _tabShown(ev: CustomEvent<{ name: string }>) {
    const path = ev.detail.name;
    if (path && path !== this._activeTab?.path) {
      navigate(path, { replace: true });
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleScrollbar,
      css`
        :host {
          display: flex;
          flex-direction: column;
          height: 100%;
        }

        :host([narrow]) {
          width: 100%;
          position: fixed;
        }

        .container {
          display: flex;
          flex: 1;
          min-height: 0;
        }

        .toolbar {
          font-size: var(--ha-font-size-xl);
          height: calc(
            var(--header-height, 0px) + var(--safe-area-inset-top, 0px)
          );
          padding-top: var(--safe-area-inset-top);
          padding-right: var(--safe-area-inset-right);
          background-color: var(--sidebar-background-color);
          font-weight: var(--ha-font-weight-normal);
          border-bottom: 1px solid var(--divider-color);
          box-sizing: border-box;
          flex-shrink: 0;
        }
        .toolbar.has-tab-row {
          border-bottom: none;
        }
        :host([narrow]) .toolbar {
          padding-left: var(--safe-area-inset-left);
        }
        .toolbar-content {
          padding: 8px 12px;
          display: flex;
          align-items: center;
          height: 100%;
          box-sizing: border-box;
        }
        :host([narrow]) .toolbar-content {
          padding: 4px;
        }
        #tabbar a {
          color: var(--sidebar-text-color);
          text-decoration: none;
        }
        #tabbar {
          display: flex;
          flex: 1;
          justify-content: center;
          font-size: var(--ha-font-size-m);
          overflow: hidden;
        }

        #tabbar > a {
          overflow: hidden;
          max-width: 45%;
        }

        #tabbar > a:focus-visible {
          outline: var(--wa-focus-ring);
          outline-offset: calc(-1 * var(--wa-focus-ring-width));
          background-color: rgba(var(--rgb-secondary-text-color), 0.08);
        }

        @supports (color: color-mix(in srgb, black, transparent)) {
          #tabbar > a:focus-visible {
            background-color: color-mix(
              in srgb,
              var(--secondary-text-color) 8%,
              transparent
            );
          }
        }

        .visually-hidden {
          position: absolute;
          width: 1px;
          height: 1px;
          margin: -1px;
          overflow: hidden;
          clip-path: inset(50%);
          white-space: nowrap;
        }

        .tab-row {
          flex-shrink: 0;
          padding-left: var(--safe-area-inset-left, 0px);
          padding-right: var(--safe-area-inset-right, 0px);
          color: var(--sidebar-text-color);
          background-color: var(--sidebar-background-color);
          border-bottom: 1px solid var(--divider-color);
          --ha-tab-track-color: transparent;
        }
        .tab-row ha-tab-group-tab::part(base) {
          padding: 0;
        }
        .tab-row a {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          padding: var(--ha-space-3) var(--ha-space-4);
          color: inherit;
          text-decoration: none;
          white-space: nowrap;
        }
        .badge {
          padding: 0 var(--ha-space-2);
          border-radius: var(--ha-border-radius-pill);
          font-size: var(--ha-font-size-s);
          line-height: var(--ha-line-height-normal);
          white-space: nowrap;
          color: var(--text-primary-color);
          background-color: var(--warning-color);
        }

        :host(:not([narrow])) #toolbar-icon {
          min-width: 48px;
        }

        ha-icon-button-arrow-prev,
        ::slotted([slot="toolbar-icon"]) {
          display: flex;
          flex-shrink: 0;
          pointer-events: auto;
          color: var(--sidebar-icon-color);
        }

        .main-title {
          min-width: 0;
          flex: 1;
          max-height: var(--header-height);
          line-height: var(--ha-line-height-normal);
          color: var(--sidebar-text-color);
          margin-inline-start: var(--main-title-margin, var(--ha-space-6));
        }
        .narrow .main-title {
          margin-inline-start: var(--main-title-margin, var(--ha-space-2));
        }
        .main-title h1 {
          margin: 0;
          font: inherit;
        }

        .content {
          position: relative;
          width: 100%;
          box-sizing: border-box;
          padding-right: var(--safe-area-inset-right);
          overflow: auto;
        }
        :host([narrow]) .content {
          padding-left: var(--safe-area-inset-left);
        }
        /* The fab spacer already clears the bottom safe area, which includes
           the app's bottom bar. Pages that clear it themselves, like data
           tables, set the variable to 0px. */
        :host([narrow]:not([has-fab])) .content {
          padding-bottom: var(
            --tabs-subpage-content-padding-bottom,
            var(--safe-area-inset-bottom, 0px)
          );
        }

        .content .fab-bottom-space {
          height: calc(64px + var(--safe-area-inset-bottom, 0px));
        }

        #fab {
          position: fixed;
          right: calc(16px + var(--safe-area-inset-right, 0px));
          inset-inline-end: calc(16px + var(--safe-area-inset-right));
          inset-inline-start: initial;
          bottom: calc(16px + var(--safe-area-inset-bottom, 0px));
          z-index: 1;
          display: flex;
          flex-wrap: wrap;
          justify-content: flex-end;
          gap: var(--ha-space-2);
          --ha-button-box-shadow: var(--ha-box-shadow-l);
        }
        #fab[is-wide] {
          bottom: 24px;
          right: 24px;
          inset-inline-end: 24px;
          inset-inline-start: initial;
        }

        .pane {
          border-right: 1px solid var(--divider-color);
          border-inline-end: 1px solid var(--divider-color);
          border-inline-start: initial;
          box-sizing: border-box;
          display: flex;
          flex: 0 0 var(--sidepane-width, 250px);
          width: var(--sidepane-width, 250px);
          flex-direction: column;
          position: relative;
        }
        .pane .ha-scrollbar {
          flex: 1;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hass-tabs-subpage": HassTabsSubpage;
  }
}
