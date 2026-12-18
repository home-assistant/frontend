import {
  mdiAlertDecagramOutline,
  mdiArrowUpBoldCircle,
  mdiArrowUpBoldCircleOutline,
  mdiFlask,
  mdiPuzzle,
  mdiRefresh,
  mdiStorePlus,
} from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { navigate } from "../../../common/navigate";
import { caseInsensitiveStringCompare } from "../../../common/string/compare";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/input/ha-input-search";
import { ConnectionSubscriptionController } from "../../../data/connection-subscription-controller";
import { apiContext, internationalizationContext } from "../../../data/context";
import type {
  HassioAddonInfo,
  HassioAddonsInfo,
} from "../../../data/hassio/addon";
import {
  fetchHassioAddonInfo,
  fetchHassioAddonsInfo,
} from "../../../data/hassio/addon";
import type { SupervisorAppEvent } from "../../../data/supervisor/supervisor";
import {
  fetchAppOperations,
  subscribeSupervisorAppEvents,
} from "../../../data/supervisor/supervisor";
import "../../../layouts/hass-error-screen";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-subpage";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
  Route,
} from "../../../types";
import { getAppDisplayName } from "./common/app";
import { checkForAppUpdates } from "./common/check-for-updates";
import "./components/supervisor-apps-card-content";
import type { AppTag } from "./components/supervisor-apps-card-content";
import { supervisorAppsStyle } from "./resources/supervisor-apps-style";

@customElement("ha-config-apps-installed")
export class HaConfigAppsInstalled extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _addonInfo?: HassioAddonsInfo;

  @state() private _filter?: string;

  @state() private _error?: string;

  @state() private _checkingUpdates = false;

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

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    // Only needed without installed apps, so it isn't part of the page
    if (
      changedProps.has("_addonInfo") &&
      this._addonInfo?.addons.length === 0
    ) {
      import("./components/supervisor-apps-empty-state");
    }
  }

  protected render(): TemplateResult {
    if (this._error) {
      return html`
        <hass-error-screen .error=${this._error}></hass-error-screen>
      `;
    }

    if (!this._addonInfo) {
      return html`
        <hass-loading-screen .narrow=${this.narrow}></hass-loading-screen>
      `;
    }

    const hasApps = this._addonInfo.addons.length > 0;
    const addons = this._getAddons(
      this._addonInfo.addons,
      this._i18n.locale.language,
      this._filter
    );

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .route=${this.route}
        back-path="/config"
        .header=${this._i18n.localize("ui.panel.config.apps.caption")}
      >
        <ha-icon-button
          slot="toolbar-icon"
          .disabled=${this._checkingUpdates}
          @click=${this._handleCheckUpdates}
          .path=${mdiRefresh}
          .label=${this._i18n.localize(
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
                    .placeholder=${this._i18n.localize(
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
                        ${this._i18n.localize(
                          "ui.panel.config.apps.installed.no_results"
                        )}
                      </p>`
                    : html`<div class="content">
                        ${addons.map((addon) => this._renderApp(addon))}
                      </div>`
                }
              `
            : html`<supervisor-apps-empty-state></supervisor-apps-empty-state>`
        }
        ${
          hasApps
            ? html`<ha-button
                class="fab"
                size="l"
                href="/config/apps/available"
              >
                <ha-svg-icon slot="start" .path=${mdiStorePlus}></ha-svg-icon>
                ${this._i18n.localize("ui.panel.config.apps.installed.add_app")}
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
                ? this._i18n.localize(
                    "ui.panel.config.apps.installed.app_stopped"
                  )
                : addon.update_available
                  ? this._i18n.localize(
                      "ui.panel.config.apps.installed.app_update_available"
                    )
                  : this._i18n.localize(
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

  private _getAddons = memoizeOne(
    (addons: HassioAddonInfo[], language: string, filter?: string) => {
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
        caseInsensitiveStringCompare(a.name, b.name, language)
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
        fetchHassioAddonsInfo(this._api.callWS),
        // Operations only decorate the list, so they must not fail the page
        fetchAppOperations(this._api.callWS).catch(() => ({})),
      ]);
    } catch (err: any) {
      if (load === this._loads) {
        this._queuedEvents = undefined;
        this._error =
          err.message ||
          this._i18n.localize("ui.panel.config.apps.error_loading");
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
      app = await fetchHassioAddonInfo(this._api.callWS, slug);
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
      await checkForAppUpdates(this, this._api.callWS, this._i18n.localize);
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
        label: this._i18n.localize(
          `ui.panel.config.apps.state.update_available`
        ),
        variant: "brand",
        iconPath: mdiArrowUpBoldCircleOutline,
      });
    }
    if (addon.stage !== "stable") {
      labels.push({
        label: this._i18n.localize(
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
