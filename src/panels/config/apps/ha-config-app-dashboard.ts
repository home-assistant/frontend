import {
  mdiCogs,
  mdiFileDocument,
  mdiInformationVariant,
  mdiTextBoxOutline,
} from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { keyed } from "lit/directives/keyed";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import { goBack, navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { extractSearchParam } from "../../../common/url/search-params";
import { ConnectionSubscriptionController } from "../../../data/connection-subscription-controller";
import { apiContext } from "../../../data/context";
import type { HassioAddonDetails } from "../../../data/hassio/addon";
import { fetchHassioAddonInfo } from "../../../data/hassio/addon";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import {
  addStoreRepository,
  fetchSupervisorStore,
} from "../../../data/supervisor/store";
import type { SupervisorAppEvent } from "../../../data/supervisor/supervisor";
import { subscribeSupervisorAppEvents } from "../../../data/supervisor/supervisor";
import { showConfirmationDialog } from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-error-screen";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-tabs-subpage";
import type { PageNavigation } from "../../../layouts/hass-tabs-subpage";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistantApi, Route } from "../../../types";

// Import app-view components
import "./app-view/supervisor-app-router";
import {
  shouldApplyDeferredAppReload,
  shouldDeferAppReload,
  shouldReloadAppOnEvent,
} from "./common/app-event-reload";

@customElement("ha-config-app-dashboard")
class HaConfigAppDashboard extends LitElement {
  @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @state() private _addon?: HassioAddonDetails;

  @state() private _error?: string;

  @state() private _controlEnabled = false;

  @state() private _fromStore = false;

  @state() private _loading = true;

  // Refreshed app held back while the Configuration tab is open, so a
  // background refresh cannot discard unsaved editor drafts.
  private _deferredAddon?: HassioAddonDetails;

  private _backgroundLoadId = 0;

  constructor() {
    super();
    // An update from the Info tab runs through update.install, so no
    // hass-api-called event fires. Reload the app when its job is done,
    // so the Configuration tab shows the new options and schema.
    new ConnectionSubscriptionController(this, {
      subscribe: async (connection) =>
        subscribeSupervisorAppEvents(
          connection,
          (appEvent) => this._handleAppEvent(appEvent),
          () => this._reloadAfterMissedEvents()
        ),
    });
  }

  private _computeTail = memoizeOne((route: Route) => {
    const pathParts = route.path.split("/").filter(Boolean);
    // Path is like /<slug>/info or /<slug>/config
    const slug = pathParts[0] || "";
    const subPath = pathParts.slice(1).join("/");

    return {
      prefix: route.prefix + "/" + slug,
      path: subPath ? "/" + subPath : "",
    };
  });

  protected async firstUpdated(): Promise<void> {
    this._fromStore = extractSearchParam("store") === "true";
    const repositoryUrl = extractSearchParam("repository_url");
    if (repositoryUrl) {
      navigate(`/config/app/${this.route.path.split("/")[1]}`, {
        replace: true,
      });
    }
    await this._loadAddon(repositoryUrl);
    this.addEventListener("hass-api-called", (ev) => this._apiCalled(ev));
    this._loading = false;
  }

  protected updated(changedProperties: PropertyValues<this>) {
    if (changedProperties.has("route") && this.route) {
      const oldRoute = changedProperties.get("route") as Route | undefined;
      const [, oldSlug, oldTab = "info"] = oldRoute?.path.split("/") ?? [];
      const [, newSlug, newTab = "info"] = this.route.path.split("/");

      if (oldSlug !== newSlug && newSlug && !this._loading) {
        this._deferredAddon = undefined;
        this._loadAddon();
      } else if (
        this._deferredAddon?.slug === newSlug &&
        shouldApplyDeferredAppReload(oldRoute?.path, this.route.path)
      ) {
        // Leaving Configuration: apply the held-back refresh so the next
        // visit shows the new options and schema.
        this._addon = this._deferredAddon;
        this._deferredAddon = undefined;
        this._error = undefined;
      } else if (oldRoute && oldTab !== "info" && newTab === "info") {
        // The app can change while another tab shows
        this._loadAddon();
      }
    }
  }

  protected render(): TemplateResult {
    if (this._error) {
      return html`<hass-error-screen
        .error=${this._error}
      ></hass-error-screen>`;
    }

    if (!this._addon) {
      return html`<hass-loading-screen
        .narrow=${this.narrow}
      ></hass-loading-screen>`;
    }

    const addonTabs: PageNavigation[] = [
      {
        translationKey: "ui.panel.config.apps.panel.info",
        path: `/config/app/${this._addon.slug}/info`,
        iconPath: mdiInformationVariant,
      },
    ];

    if (this._addon.documentation) {
      addonTabs.push({
        translationKey: "ui.panel.config.apps.panel.documentation",
        path: `/config/app/${this._addon.slug}/documentation`,
        iconPath: mdiFileDocument,
      });
    }

    if (this._addon.version) {
      addonTabs.push(
        {
          translationKey: "ui.panel.config.apps.panel.configuration",
          path: `/config/app/${this._addon.slug}/config`,
          iconPath: mdiCogs,
        },
        {
          translationKey: "ui.panel.config.apps.panel.log",
          path: `/config/app/${this._addon.slug}/logs`,
          iconPath: mdiTextBoxOutline,
        }
      );
    }

    const route = this._computeTail(this.route);

    return html`
      <hass-tabs-subpage
        .route=${route}
        .tabs=${addonTabs}
        back-path=${this._fromStore ? "/config/apps/available" : "/config/apps"}
      >
        <span slot="header">${this._addon.name}</span>
        ${keyed(
          this._addon.slug,
          html`<supervisor-app-router
            .route=${route}
            .narrow=${this.narrow}
            .addon=${this._addon}
            .controlEnabled=${this._controlEnabled}
            @system-managed-take-control=${this._enableControl}
          ></supervisor-app-router>`
        )}
      </hass-tabs-subpage>
    `;
  }

  private async _loadAddon(
    repositoryUrl?: string | null,
    background = false
  ): Promise<void> {
    const slug = this.route.path.split("/")[1];
    if (!slug) {
      this._error = "No addon specified";
      return;
    }
    const backgroundLoadId = background ? ++this._backgroundLoadId : 0;

    try {
      const addon = await fetchHassioAddonInfo(this._api.callWS, slug);
      if (background) {
        // Only the latest background refresh for the app still on screen
        // may replace or defer the current app.
        if (
          backgroundLoadId !== this._backgroundLoadId ||
          this.route.path.split("/")[1] !== slug
        ) {
          return;
        }
        if (
          this._addon?.slug === slug &&
          shouldDeferAppReload(this.route.path)
        ) {
          this._deferredAddon = addon;
          this._error = undefined;
          return;
        }
      }
      this._addon = addon;
      this._deferredAddon = undefined;
      // A successful fetch must clear a previous error, otherwise a
      // transient background failure leaves the error screen stuck.
      this._error = undefined;
    } catch (err: any) {
      if (background && this._addon) {
        // Keep showing the current app (and any unsaved drafts) when a
        // background refresh fails transiently.
        return;
      }
      if (repositoryUrl) {
        try {
          await this._handleMissingRepository(slug, repositoryUrl);
          if (this._addon) {
            // Clear error if we successfully added the repository and loaded the addon
            this._error = undefined;
            return;
          }
        } catch (addRepoErr: any) {
          this._error = extractApiErrorMessage(addRepoErr, this._localize);
          return;
        }
      }
      this._error = this._localize(
        "ui.panel.config.apps.dashboard.error_loading_app",
        { error: extractApiErrorMessage(err, this._localize) }
      );
    }
  }

  private async _handleMissingRepository(
    slug: string,
    repositoryUrl: string
  ): Promise<void> {
    const storeInfo = await fetchSupervisorStore(this._api.callWS);
    if (storeInfo.repositories.some((repo) => repo.source === repositoryUrl)) {
      // Repository is already installed, addon just doesn't exist
      return;
    }

    if (
      !(await showConfirmationDialog(this, {
        title: this._localize("ui.panel.config.apps.my.add_repository_title"),
        text: this._localize(
          "ui.panel.config.apps.my.add_repository_description",
          { repository: repositoryUrl }
        ),
        confirmText: this._localize("ui.common.add"),
        dismissText: this._localize("ui.common.cancel"),
      }))
    ) {
      this._error = this._localize(
        "ui.panel.config.apps.my.error_repository_not_found"
      );
      return;
    }

    await addStoreRepository(this._api.callWS, repositoryUrl);
    this._addon = await fetchHassioAddonInfo(this._api.callWS, slug);
  }

  private async _apiCalled(ev): Promise<void> {
    if (!ev.detail.success) {
      return;
    }

    const pathSplit: string[] = ev.detail.path?.split("/");

    if (!pathSplit || pathSplit.length === 0) {
      return;
    }

    const path: string = pathSplit[pathSplit.length - 1];

    if (["uninstall", "install", "update", "start", "stop"].includes(path)) {
      fireEvent(this, "apps-collection-refresh", {
        collection: "addon",
      });
    }

    if (path === "uninstall") {
      // The user can leave the page while the uninstall runs
      if (this.isConnected) {
        goBack(this._fromStore ? "/config/apps/available" : "/config/apps");
      }
    } else {
      // Reload app info
      await this._loadAddon();
    }
  }

  private _handleAppEvent(appEvent: SupervisorAppEvent) {
    if (this._loading) {
      return;
    }
    const slug = this.route?.path.split("/")[1];
    if (shouldReloadAppOnEvent(appEvent, slug)) {
      this._loadAddon(undefined, true);
    }
  }

  private _reloadAfterMissedEvents() {
    if (!this._loading) {
      this._loadAddon(undefined, true);
    }
  }

  private _enableControl() {
    this._controlEnabled = true;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          color: var(--primary-text-color);
        }
        .content {
          padding: var(--ha-space-6) 0 var(--ha-space-8);
          display: flex;
          flex-direction: column;
          align-items: center;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-app-dashboard": HaConfigAppDashboard;
  }
}
