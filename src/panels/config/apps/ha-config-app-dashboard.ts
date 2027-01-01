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
  backgroundAppLoadFailureAction,
  isAppShownForRoute,
  isDeferredRetryBlockingRoute,
  isCurrentAppLoad,
  shouldApplyDeferredAppReload,
  shouldDeferBackgroundAppReload,
  shouldInheritDeferredRetry,
  shouldLoadAppOnSlugChange,
  shouldQueueAppReloadWhileLoading,
  shouldReloadAppOnEvent,
  shouldRetryDeferredAppReload,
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

  // A background refresh arrived while the Configuration tab was open.
  // Applying it would discard unsaved editor drafts, so the app is
  // fetched again on leaving the tab instead of applying a snapshot
  // that settings saved in the meantime would make stale.
  private _deferredReload = false;

  // A deferred-refresh retry is fetching after entering Configuration.
  // Its response applies on arrival, so the editors stay blocked behind
  // the loading screen until it settles; otherwise edits started while
  // the retry is pending would be discarded by the new app object.
  @state() private _deferredRetryPending = false;

  // Generation of the pending deferred retry, so only that load clears
  // the blocking state. A newer load for the same app superseding the
  // retry takes over this generation together with the forced-apply
  // intent, so the superseded retry cannot unblock the editors early
  // and the newest load cannot defer behind edits started meanwhile.
  private _deferredRetryGeneration?: number;

  // App the pending deferred retry belongs to; a load for another app
  // must not inherit its blocking state.
  private _deferredRetrySlug?: string;

  // One generation for foreground and background loads alike, so a slow
  // background refresh cannot overwrite a newer foreground reload.
  private _loadGeneration = 0;

  // Slug of a foreground reload that has not applied yet. A newer
  // background load supersedes its response, so the background load must
  // apply in its place instead of deferring on the Configuration tab.
  private _pendingForegroundSlug?: string;

  // A job finished (or events were missed) during the initial load,
  // whose fetch may return the pre-update snapshot. Reload in the
  // background once the initial load finishes instead of dropping it.
  private _reloadAfterInitialLoad = false;

  private _subscribed = false;

  constructor() {
    super();
    // An update from the Info tab runs through update.install, so no
    // hass-api-called event fires. Reload the app when its job is done,
    // so the Configuration tab shows the new options and schema.
    new ConnectionSubscriptionController(this, {
      subscribe: async (connection) => {
        const unsub = await subscribeSupervisorAppEvents(
          connection,
          (appEvent) => this._handleAppEvent(appEvent),
          () => this._reloadAfterMissedEvents()
        );
        // The first load happens in firstUpdated. A later subscription
        // follows a detach from the page (hidden panels are detached
        // after five minutes), which loses events without a reconnect.
        if (this._subscribed) {
          this._reloadAfterMissedEvents();
        }
        this._subscribed = true;
        return unsub;
      },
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
    await this._loadInitialAddon(repositoryUrl);
    this.addEventListener("hass-api-called", (ev) => this._apiCalled(ev));
    this._loading = false;
    if (this._reloadAfterInitialLoad) {
      this._reloadAfterInitialLoad = false;
      this._loadAddon(undefined, true);
    }
  }

  protected updated(changedProperties: PropertyValues<this>) {
    if (changedProperties.has("route") && this.route) {
      const oldRoute = changedProperties.get("route") as Route | undefined;
      const [, , oldTab = "info"] = oldRoute?.path.split("/") ?? [];
      const [, , newTab = "info"] = this.route.path.split("/");

      if (
        shouldLoadAppOnSlugChange(
          oldRoute?.path,
          this.route.path,
          this._loading
        )
      ) {
        this._deferredReload = false;
        // A pending retry belongs to the previous app; it must not keep
        // the new app's Configuration tab blocked. Its response is
        // superseded by the foreground load below.
        this._deferredRetryPending = false;
        this._deferredRetryGeneration = undefined;
        this._deferredRetrySlug = undefined;
        this._loadAddon();
      } else if (
        this._deferredReload &&
        shouldApplyDeferredAppReload(oldRoute?.path, this.route.path)
      ) {
        // Leaving Configuration: fetch the current app so the next visit
        // shows the new options and schema, including settings saved
        // while the refresh was deferred.
        this._deferredReload = false;
        this._loadAddon(undefined, true, true);
      } else if (
        this._deferredReload &&
        shouldRetryDeferredAppReload(oldRoute?.path, this.route.path)
      ) {
        // The deferred fetch failed transiently and kept its flag.
        // Entering Configuration again retries and applies it, with the
        // editors blocked until it settles so edits started while the
        // retry is pending are not discarded by its response, instead
        // of showing the stale options and schema for this visit.
        this._deferredReload = false;
        this._deferredRetryPending = true;
        this._loadAddon(undefined, true, true, true);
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

    // Never render the previous app under the new app's URL while it
    // loads (or its load fails): show the loading screen until the app
    // on screen is the app in the route.
    if (
      !this._addon ||
      !isAppShownForRoute(this._addon.slug, this.route?.path) ||
      isDeferredRetryBlockingRoute(this._deferredRetryPending, this.route?.path)
    ) {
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

  private async _loadInitialAddon(
    repositoryUrl?: string | null
  ): Promise<void> {
    // Back/Forward can change the app while the initial fetch is
    // pending; updated() skips the new load while _loading, and the
    // slug guard discards the original response. Fetch again until the
    // app on screen is the one that was loaded, instead of clearing
    // _loading with no app and leaving the loading screen stuck.
    const slug = this.route.path.split("/")[1];
    // No early return for a missing slug: _loadAddon sets the
    // missing-app error, otherwise /config/app without a slug would
    // keep the loading screen forever once _loading clears.
    await this._loadAddon(repositoryUrl);
    if (this.route.path.split("/")[1] !== slug) {
      await this._loadInitialAddon();
    }
  }

  private async _loadAddon(
    repositoryUrl?: string | null,
    background = false,
    deferredRetry = false,
    forceApply = false
  ): Promise<void> {
    const slug = this.route.path.split("/")[1];
    if (!slug) {
      this._deferredRetryPending = false;
      this._deferredRetryGeneration = undefined;
      this._deferredRetrySlug = undefined;
      this._error = "No addon specified";
      return;
    }
    const generation = ++this._loadGeneration;
    // A load superseding a pending deferred retry for this app inherits
    // its blocking and forced-apply intent: the editors stay blocked
    // until this newest load settles, and its response applies instead
    // of deferring behind edits that could start once the superseded
    // retry settles and would otherwise unblock them.
    const inheritsRetry = shouldInheritDeferredRetry(
      this._deferredRetryPending,
      this._deferredRetrySlug,
      slug
    );
    if (this._deferredRetryPending && !inheritsRetry && !deferredRetry) {
      // The route already shows another app before updated() cleared
      // the previous app's retry; it must not block the new app.
      this._deferredRetryPending = false;
      this._deferredRetryGeneration = undefined;
      this._deferredRetrySlug = undefined;
    }
    const effectiveDeferredRetry = deferredRetry || inheritsRetry;
    const effectiveForceApply = forceApply || inheritsRetry;
    if (effectiveDeferredRetry && effectiveForceApply) {
      this._deferredRetryGeneration = generation;
      this._deferredRetrySlug = slug;
    }
    if (!background) {
      this._pendingForegroundSlug = slug;
      if (this._addon?.slug !== slug) {
        // The previous app's error must not cover the new app's URL
        // while it loads.
        this._error = undefined;
      }
    }

    try {
      const addon = await fetchHassioAddonInfo(this._api.callWS, slug);
      // Only the latest load for the app still on screen may replace or
      // defer the current app, whether it ran in the foreground or the
      // background.
      if (
        !isCurrentAppLoad(
          generation,
          this._loadGeneration,
          slug,
          this.route.path.split("/")[1]
        )
      ) {
        this._clearPendingForeground(slug);
        this._clearDeferredRetryPending(generation);
        return;
      }
      if (
        background &&
        !effectiveForceApply &&
        this._addon?.slug === slug &&
        shouldDeferBackgroundAppReload(
          this.route.path,
          slug,
          this._pendingForegroundSlug
        )
      ) {
        this._deferredReload = true;
        this._error = undefined;
        this._clearDeferredRetryPending(generation);
        return;
      }
      this._addon = addon;
      this._clearDeferredRetryPending(generation);
      this._deferredReload = false;
      if (this._pendingForegroundSlug === slug) {
        this._pendingForegroundSlug = undefined;
      }
      // A successful fetch must clear a previous error, otherwise a
      // transient background failure leaves the error screen stuck.
      this._error = undefined;
    } catch (err: any) {
      if (
        !isCurrentAppLoad(
          generation,
          this._loadGeneration,
          slug,
          this.route.path.split("/")[1]
        )
      ) {
        this._clearPendingForeground(slug);
        this._clearDeferredRetryPending(generation);
        return;
      }
      if (background) {
        const failureAction = backgroundAppLoadFailureAction(
          this._pendingForegroundSlug,
          this._addon?.slug,
          slug
        );
        if (failureAction === "retry-foreground") {
          // This background load superseded a foreground reload that had
          // to update the form, and then failed itself. Retry in the
          // foreground so the form does not keep stale options and the
          // previous app is not left under the new URL.
          this._pendingForegroundSlug = undefined;
          await this._loadAddon();
          this._clearDeferredRetryPending(generation);
          return;
        }
        if (failureAction === "suppress") {
          // Keep showing the current app (and any unsaved drafts) when a
          // background refresh fails transiently. A deferred refresh
          // keeps its flag, so entering Configuration retries it instead
          // of keeping the stale options and schema.
          if (effectiveDeferredRetry) {
            this._deferredReload = true;
          }
          this._clearDeferredRetryPending(generation);
          return;
        }
      }
      this._clearDeferredRetryPending(generation);
      if (this._pendingForegroundSlug === slug) {
        this._pendingForegroundSlug = undefined;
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

  private _clearDeferredRetryPending(generation: number) {
    // Only the load owning the deferred retry unblocks the editors. A
    // newer load for the same app takes over the ownership when it
    // supersedes the retry, so the superseded retry settling (its
    // response discarded) cannot unblock the editors before the newest
    // load applies.
    if (this._deferredRetryGeneration === generation) {
      this._deferredRetryGeneration = undefined;
      this._deferredRetrySlug = undefined;
      this._deferredRetryPending = false;
    }
  }

  private _clearPendingForeground(slug: string) {
    // A superseded foreground reload for the app still on screen keeps
    // its apply intent for the newer background load. Once another app
    // is on screen, the intent is stale and must not let a later
    // background load discard drafts.
    if (
      this._pendingForegroundSlug === slug &&
      this.route.path.split("/")[1] !== slug
    ) {
      this._pendingForegroundSlug = undefined;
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
    const slug = this.route?.path.split("/")[1];
    if (shouldQueueAppReloadWhileLoading(appEvent, slug, this._loading)) {
      this._reloadAfterInitialLoad = true;
      return;
    }
    if (!this._loading && shouldReloadAppOnEvent(appEvent, slug)) {
      this._loadAddon(undefined, true);
    }
  }

  private _reloadAfterMissedEvents() {
    if (this._loading) {
      this._reloadAfterInitialLoad = true;
    } else {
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
