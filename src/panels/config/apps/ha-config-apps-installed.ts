import {
  mdiAlertDecagramOutline,
  mdiArrowUpBoldCircle,
  mdiArrowUpBoldCircleOutline,
  mdiFlask,
  mdiOpenInNew,
  mdiPuzzle,
  mdiRefresh,
  mdiStorePlus,
} from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { loadImage } from "../../../common/dom/load-image";
import { navigate } from "../../../common/navigate";
import { caseInsensitiveStringCompare } from "../../../common/string/compare";
import { isExternalHassUrl } from "../../../common/url/hass-url";
import { waitForMs } from "../../../common/util/wait";
import "../../../components/ha-app-icon";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/input/ha-input-search";
import { ConnectionSubscriptionController } from "../../../data/connection-subscription-controller";
import type {
  HassioAddonInfo,
  HassioAddonsInfo,
} from "../../../data/hassio/addon";
import {
  fetchHassioAddonInfo,
  fetchHassioAddonsInfo,
} from "../../../data/hassio/addon";
import { supervisorUrl } from "../../../data/hassio/common";
import type { StoreAddon } from "../../../data/supervisor/store";
import { fetchSupervisorStore } from "../../../data/supervisor/store";
import type { SupervisorAppEvent } from "../../../data/supervisor/supervisor";
import {
  fetchAppOperations,
  subscribeSupervisorAppEvents,
} from "../../../data/supervisor/supervisor";
import "../../../layouts/hass-error-screen";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-subpage";
import type { HomeAssistant, Route } from "../../../types";
import { documentationUrl } from "../../../util/documentation-url";
import { getAppDisplayName } from "./common/app";
import { checkForAppUpdates } from "./common/check-for-updates";
import {
  FEATURED_APPS,
  HIDDEN_APPS,
  SCATTER_INSTANT_COUNT,
  SCATTER_NARROW_QUERY,
  SCATTER_REVEAL_INTERVAL,
  SCATTER_SLOTS,
} from "./common/empty-state";
import "./components/supervisor-apps-card-content";
import type { AppTag } from "./components/supervisor-apps-card-content";
import { supervisorAppsStyle } from "./resources/supervisor-apps-style";

@customElement("ha-config-apps-installed")
export class HaConfigAppsInstalled extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _addonInfo?: HassioAddonsInfo;

  @state() private _filter?: string;

  @state() private _error?: string;

  @state() private _checkingUpdates = false;

  // Store apps shown around the empty state, only loaded without installed apps
  @state() private _storeApps?: StoreAddon[];

  @state() private _loadedIcons: ReadonlySet<string> = new Set();

  private _storeAppsLoad?: Promise<StoreAddon[]>;

  private _revealingIcons = false;

  // Installs and uninstalls that run now, keyed by app slug
  @state() private _operations: Record<string, "install" | "uninstall"> = {};

  private _queuedEvents?: SupervisorAppEvent[];

  private _loads = 0;

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: async (connection) => {
        try {
          return await subscribeSupervisorAppEvents(
            connection,
            (appEvent) => this._handleAppEvent(appEvent),
            () => this._loadData()
          );
        } finally {
          // Load after each subscription, also after a detach from the page
          // that lost events
          this._loadData();
        }
      },
    });
  }

  protected render(): TemplateResult {
    if (this._error) {
      return html`
        <hass-error-screen
          .hass=${this.hass}
          .error=${this._error}
        ></hass-error-screen>
      `;
    }

    if (!this._addonInfo) {
      return html`
        <hass-loading-screen
          .hass=${this.hass}
          .narrow=${this.narrow}
        ></hass-loading-screen>
      `;
    }

    const hasApps = this._addonInfo.addons.length > 0;
    const addons = this._getAddons(this._addonInfo.addons, this._filter);

    return html`
      <hass-subpage
        .hass=${this.hass}
        .narrow=${this.narrow}
        .route=${this.route}
        back-path="/config"
        .header=${this.hass.localize("ui.panel.config.apps.caption")}
      >
        <ha-icon-button
          slot="toolbar-icon"
          .disabled=${this._checkingUpdates}
          @click=${this._handleCheckUpdates}
          .path=${mdiRefresh}
          .label=${this.hass.localize(
            "ui.panel.config.apps.store.check_updates"
          )}
        ></ha-icon-button>
        ${
          hasApps
            ? html`
                <div class="search">
                  <ha-input-search
                    appearance="outlined"
                    .value=${this._filter}
                    .placeholder=${this.hass.localize(
                      "ui.panel.config.apps.installed.search",
                      { number: this._addonInfo.addons.length }
                    )}
                    @input=${this._handleSearchChange}
                  >
                  </ha-input-search>
                </div>
                ${
                  addons.length === 0
                    ? html`<p class="no-results">
                        ${this.hass.localize(
                          "ui.panel.config.apps.installed.no_results"
                        )}
                      </p>`
                    : html`<div class="content">
                        ${addons.map((addon) => this._renderApp(addon))}
                      </div>`
                }
              `
            : this._renderEmpty()
        }
        ${
          hasApps
            ? html`<ha-button
                class="fab"
                size="l"
                href="/config/apps/available"
              >
                <ha-svg-icon slot="start" .path=${mdiStorePlus}></ha-svg-icon>
                ${this.hass.localize("ui.panel.config.apps.installed.add_app")}
              </ha-button>`
            : nothing
        }
      </hass-subpage>
    `;
  }

  private _renderApp(addon: HassioAddonInfo) {
    return html`
      <ha-card
        role="button"
        tabindex="0"
        outlined
        .addon=${addon}
        @click=${this._addonTapped}
        aria-label=${getAppDisplayName(addon.name, addon.stage)}
      >
        <div class="card-content">
          <supervisor-apps-card-content
            .hass=${this.hass}
            .title=${addon.name}
            .stage=${addon.stage}
            .description=${addon.description}
            available
            .tags=${this._getAppTags(addon)}
            .state=${addon.state}
            .operation=${this._operations[addon.slug]}
            .icon=${addon.update_available ? mdiArrowUpBoldCircle : mdiPuzzle}
            .iconTitle=${
              addon.state !== "started"
                ? this.hass.localize(
                    "ui.panel.config.apps.installed.app_stopped"
                  )
                : addon.update_available
                  ? this.hass.localize(
                      "ui.panel.config.apps.installed.app_update_available"
                    )
                  : this.hass.localize(
                      "ui.panel.config.apps.installed.app_running"
                    )
            }
            .appSlug=${addon.slug}
            .hasAppIcon=${addon.icon}
          ></supervisor-apps-card-content>
        </div>
      </ha-card>
    `;
  }

  private _renderEmpty() {
    const apps = this._storeApps ? this._getFeaturedApps(this._storeApps) : [];

    return html`
      <div class="empty">
        <div class="scatter" aria-hidden="true">
          ${apps.map((app, index) => {
            if (!this._loadedIcons.has(app.slug)) {
              return nothing;
            }
            const slot = SCATTER_SLOTS[index];
            return html`
              <div
                class=${classMap({ bubble: true, side: Boolean(slot.side) })}
                style=${styleMap({
                  "--x": `${slot.x}%`,
                  "--y": `${slot.y}%`,
                  "--size": `${slot.size}px`,
                  "--tilt": `${slot.tilt}deg`,
                  "--index": String(index),
                  "--dx": `${slot.dx}px`,
                  "--dy": `${slot.dy}px`,
                })}
              >
                <ha-app-icon .slug=${app.slug} has-icon></ha-app-icon>
              </div>
            `;
          })}
        </div>
        <div class="empty-content">
          <ha-svg-icon class="empty-icon" .path=${mdiPuzzle}></ha-svg-icon>
          <h2>
            ${this.hass.localize("ui.panel.config.apps.installed.empty_header")}
          </h2>
          <p>
            ${this.hass.localize("ui.panel.config.apps.installed.empty_text")}
          </p>
          <ha-button size="l" href="/config/apps/available">
            <ha-svg-icon slot="start" .path=${mdiStorePlus}></ha-svg-icon>
            ${this.hass.localize("ui.panel.config.apps.installed.add_app")}
          </ha-button>
          <ha-button
            class="learn-more"
            appearance="plain"
            href=${documentationUrl(this.hass, "/apps/")}
            target="_blank"
            rel="noreferrer"
            size="s"
          >
            ${this.hass.localize("ui.panel.config.common.learn_more")}
            <ha-svg-icon slot="end" .path=${mdiOpenInNew}></ha-svg-icon>
          </ha-button>
        </div>
      </div>
    `;
  }

  private _getFeaturedApps = memoizeOne((storeApps: StoreAddon[]) => {
    const candidates = storeApps.filter((app) => app.available && app.icon);
    const featured = FEATURED_APPS.map((slug) =>
      candidates.find((app) => app.slug === slug)
    ).filter((app): app is StoreAddon => app !== undefined);
    // Fill up with other apps when a featured repository is not added
    const others = candidates.filter(
      (app) => !featured.includes(app) && !HIDDEN_APPS.includes(app.slug)
    );
    return [...featured, ...others].slice(0, SCATTER_SLOTS.length);
  });

  private async _loadStoreApps(): Promise<void> {
    // Reloads while the store loads share its request
    this._storeAppsLoad ??= fetchSupervisorStore(this.hass).then(
      (store) => store.addons,
      // The apps around the empty state are decoration only
      () => []
    );
    this._storeApps = await this._storeAppsLoad;
    this._revealIcons();
  }

  private _showsEmptyState(): boolean {
    return this.isConnected && this._addonInfo?.addons.length === 0;
  }

  private async _revealIcons(): Promise<void> {
    if (this._revealingIcons || !this._storeApps) {
      return;
    }
    this._revealingIcons = true;
    try {
      // Same CORS mode as ha-app-icon, so its image comes from the cache
      const crossOrigin = isExternalHassUrl() ? undefined : "anonymous";
      const load = (app: StoreAddon) =>
        loadImage(supervisorUrl(`addons/${app.slug}/icon`), crossOrigin);
      const reveal = (app: StoreAddon) => {
        this._loadedIcons = new Set([...this._loadedIcons, app.slug]);
      };
      // Icons that showed before the page was left stay, the rest continue
      const pending = this._getFeaturedApps(this._storeApps)
        .map((app, index) => ({ app, index }))
        .filter(({ app }) => !this._loadedIcons.has(app.slug));

      // The first apps show right away, so the page doesn't look empty
      await Promise.all(
        pending
          .filter(({ index }) => index < SCATTER_INSTANT_COUNT)
          .map(async ({ app }) => {
            if ((await load(app)) && this._showsEmptyState()) {
              reveal(app);
            }
          })
      );

      // The rest one after another, with a pause between two that show
      let lastReveal = performance.now();
      for (const { app, index } of pending) {
        if (index < SCATTER_INSTANT_COUNT) {
          continue;
        }
        if (!this._showsEmptyState()) {
          return;
        }
        // eslint-disable-next-line no-await-in-loop
        if (!(await load(app))) {
          continue;
        }
        if (
          !SCATTER_SLOTS[index].side ||
          !matchMedia(SCATTER_NARROW_QUERY).matches
        ) {
          // eslint-disable-next-line no-await-in-loop
          await waitForMs(
            Math.max(
              0,
              lastReveal + SCATTER_REVEAL_INTERVAL - performance.now()
            )
          );
          if (!this._showsEmptyState()) {
            return;
          }
          lastReveal = performance.now();
        }
        reveal(app);
      }
    } finally {
      this._revealingIcons = false;
    }
  }

  private _getAddons = memoizeOne(
    (addons: HassioAddonInfo[], filter?: string) => {
      let filteredAddons = addons;
      if (filter) {
        const lowerCaseFilter = filter.toLowerCase();
        filteredAddons = addons.filter(
          (addon) =>
            addon.name.toLowerCase().includes(lowerCaseFilter) ||
            addon.description.toLowerCase().includes(lowerCaseFilter) ||
            addon.slug.toLowerCase().includes(lowerCaseFilter)
        );
      }
      return filteredAddons.sort((a, b) =>
        caseInsensitiveStringCompare(a.name, b.name, this.hass.locale.language)
      );
    }
  );

  private _handleSearchChange(ev: InputEvent) {
    this._filter = (ev.target as HTMLInputElement).value;
  }

  private async _loadData(): Promise<void> {
    // A reconnect can start a load while another one runs; the newest wins
    const load = ++this._loads;
    // Events can arrive before or after the responses they changed, so hold
    // them until the list is in and apply them on top of it
    const queuedEvents: SupervisorAppEvent[] = [];
    this._queuedEvents = queuedEvents;
    let addonInfo: HassioAddonsInfo;
    let operations: Record<string, string>;
    try {
      [addonInfo, operations] = await Promise.all([
        fetchHassioAddonsInfo(this.hass),
        // Operations only decorate the list, so they must not fail the page
        fetchAppOperations(this.hass.callWS).catch(() => ({})),
      ]);
    } catch (err: any) {
      if (load === this._loads) {
        this._queuedEvents = undefined;
        this._error =
          err.message ||
          this.hass.localize("ui.panel.config.apps.error_loading");
      }
      return;
    }
    if (load !== this._loads) {
      return;
    }
    this._queuedEvents = undefined;
    this._error = undefined;
    this._addonInfo = addonInfo;
    this._operations = {};
    for (const [slug, operation] of Object.entries(operations)) {
      this._handleAppEvent({
        type: "job",
        slug,
        operation,
        done: false,
      });
    }
    queuedEvents.forEach((appEvent) => this._handleAppEvent(appEvent));
    if (!this._addonInfo.addons.length) {
      this._loadStoreApps();
    }
  }

  private _handleAppEvent(appEvent: SupervisorAppEvent) {
    if (this._queuedEvents) {
      this._queuedEvents.push(appEvent);
      return;
    }
    const addons = this._addonInfo?.addons;
    if (!addons) {
      return;
    }
    if (appEvent.type === "store") {
      this._loadData();
      return;
    }
    if (appEvent.type === "app") {
      this._addonInfo = {
        addons: addons.map((addon) =>
          addon.slug === appEvent.slug
            ? { ...addon, ...appEvent.update }
            : addon
        ),
      };
      return;
    }
    const { slug, operation } = appEvent;
    if (!appEvent.done) {
      if (
        (operation === "install" || operation === "uninstall") &&
        this._operations[slug] !== operation
      ) {
        this._operations = { ...this._operations, [slug]: operation };
        if (operation === "install") {
          this._addInstallingApp(slug);
        }
      }
      return;
    }
    const { [slug]: _done, ...operations } = this._operations;
    this._operations = operations;
    this._loadData();
  }

  private async _addInstallingApp(slug: string): Promise<void> {
    if (this._addonInfo!.addons.some((addon) => addon.slug === slug)) {
      return;
    }
    let app: HassioAddonInfo;
    try {
      app = await fetchHassioAddonInfo(this.hass.callWS, slug);
    } catch (_err: any) {
      return;
    }
    // The install can finish while the fetch runs
    if (
      this._operations[slug] !== "install" ||
      this._addonInfo!.addons.some((addon) => addon.slug === slug)
    ) {
      return;
    }
    this._addonInfo = { addons: [...this._addonInfo!.addons, app] };
  }

  private async _handleCheckUpdates() {
    this._checkingUpdates = true;
    try {
      await checkForAppUpdates(this, this.hass);
      // A full load keeps the cards of apps that are still installing
      this._loadData();
    } finally {
      this._checkingUpdates = false;
    }
  }

  private _addonTapped(ev: Event): void {
    const addon = (ev.currentTarget as any).addon as HassioAddonInfo;
    navigate(`/config/app/${addon.slug}/info`);
  }

  private _getAppTags(addon: HassioAddonInfo): AppTag[] {
    const labels: AppTag[] = [];

    if (addon.update_available) {
      labels.push({
        label: this.hass.localize(
          `ui.panel.config.apps.state.update_available`
        ),
        variant: "brand",
        iconPath: mdiArrowUpBoldCircleOutline,
      });
    }
    if (addon.stage !== "stable") {
      labels.push({
        label: this.hass.localize(
          `ui.panel.config.apps.dashboard.capability.stages.${addon.stage}`
        ),
        variant: addon.stage === "experimental" ? "warning" : "danger",
        iconPath:
          addon.stage === "experimental" ? mdiFlask : mdiAlertDecagramOutline,
      });
    }

    return labels;
  }

  static styles: CSSResultGroup = [
    supervisorAppsStyle,
    css`
      :host {
        display: block;
        height: 100%;
      }

      ha-card {
        cursor: pointer;
        overflow: hidden;
      }

      ha-card:hover {
        background-color: var(--ha-color-fill-neutral-quiet-resting);
      }

      .search {
        display: flex;
        align-items: center;
        width: 100%;
        height: 56px;
        position: sticky;
        top: 0;
        z-index: 2;
        padding: 0 var(--ha-space-4);
        box-sizing: border-box;
        border-bottom: 1px solid var(--divider-color);
        background: var(
          --ha-panel-toolbar-background,
          var(--primary-background-color)
        );
      }

      ha-input-search {
        flex: 1;
        min-width: 0;
      }

      .content {
        padding: var(--ha-space-6) var(--ha-space-4) var(--ha-space-4);
        margin: 0 0 var(--ha-space-18);
        gap: var(--ha-space-4);
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(336px, 100%), 1fr));
      }

      .card-content {
        padding: var(--ha-space-4) var(--ha-space-4) var(--ha-space-2);
      }

      .no-results {
        margin: var(--ha-space-8) var(--ha-space-4);
        text-align: center;
        color: var(--secondary-text-color);
      }

      .empty {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        min-height: 100%;
        padding: var(--ha-space-4);
        overflow: hidden;
      }

      .scatter {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        direction: ltr;
        pointer-events: none;
      }

      .bubble {
        position: absolute;
        left: var(--x);
        top: var(--y);
        display: flex;
        box-sizing: border-box;
        width: var(--size);
        height: var(--size);
        margin: calc(var(--size) / -2);
        padding: calc(var(--size) / 6);
        border-radius: var(--ha-border-radius-xl);
        background-color: var(--card-background-color);
        box-shadow: var(--ha-box-shadow-s);
        opacity: 0.7;
        transform: rotate(var(--tilt));
        animation:
          appear calc(3 * var(--ha-animation-duration-slow)) ease-out backwards,
          drift calc(16s + var(--index) * 0.9s) ease-in-out
            calc(var(--index) * -2.3s) infinite;
      }

      ha-app-icon {
        --ha-app-icon-size: 100%;
      }

      .empty-content {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        max-width: 500px;
        text-align: center;
      }

      .empty-icon {
        --mdc-icon-size: 80px;
      }

      .empty-content h2 {
        margin-block: var(--ha-space-5);
        font-family: var(--ha-font-family-heading);
        font-size: var(--ha-font-size-3xl);
        font-weight: var(--ha-font-weight-normal);
        line-height: var(--ha-line-height-condensed);
      }

      .empty-content p {
        margin: 0 0 var(--ha-space-6);
      }

      .learn-more {
        margin-top: var(--ha-space-3);
      }

      @keyframes appear {
        from {
          opacity: 0;
          scale: 0.6;
        }
      }

      @keyframes drift {
        0%,
        100% {
          transform: translate(0, 0) rotate(var(--tilt));
        }
        25% {
          transform: translate(var(--dx), calc(-1 * var(--dy)))
            rotate(calc(var(--tilt) + 4deg));
        }
        50% {
          transform: translate(calc(-0.4 * var(--dx)), var(--dy))
            rotate(calc(var(--tilt) - 3deg));
        }
        75% {
          transform: translate(calc(-1 * var(--dx)), calc(-0.3 * var(--dy)))
            rotate(var(--tilt));
        }
      }

      @media (max-width: 600px) {
        .bubble {
          scale: 0.8;
        }
        .bubble.side {
          display: none;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .bubble {
          animation: appear var(--ha-animation-duration-slow) backwards;
        }
      }

      ha-button.fab {
        position: fixed;
        right: calc(var(--ha-space-4) + var(--safe-area-inset-right));
        bottom: calc(var(--ha-space-4) + var(--safe-area-inset-bottom));
        inset-inline-end: calc(
          var(--ha-space-4) + var(--safe-area-inset-right)
        );
        inset-inline-start: initial;
        z-index: 1;
        --ha-button-box-shadow: var(--ha-box-shadow-l);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-apps-installed": HaConfigAppsInstalled;
  }
}
