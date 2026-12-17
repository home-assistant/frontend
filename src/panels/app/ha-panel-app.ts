import type { ContextType } from "@lit/context";
import { mdiMenu } from "@mdi/js";
import type { Connection } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { createRef, ref } from "lit/directives/ref";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import { navigate } from "../../common/navigate";
import { computeRouteTail } from "../../common/url/route";
import type { LocalizeFunc } from "../../common/translations/localize";
import { nextRender } from "../../common/util/render-status";
import "../../components/ha-icon-button";
import { apiContext, connectionContext, uiContext } from "../../data/context";
import { startHassioAddon } from "../../data/hassio/addon";
import { extractApiErrorMessage } from "../../data/hassio/common";
import type { IngressAppInfo } from "../../data/hassio/ingress";
import {
  createHassioSession,
  fetchIngressAppInfo,
  refreshHassioSession,
} from "../../data/hassio/ingress";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../dialogs/generic/show-dialog-box";
import "../../layouts/hass-loading-screen";
import type { HomeAssistantUI, PanelInfo, Route } from "../../types";

interface AppPanelConfig {
  addon?: string;
}

type AppPanelUi = Pick<HomeAssistantUI, "dockedSidebar" | "kioskMode">;

// Time to wait for app to start before we ask the user if we should try again
const START_WAIT_TIME = 30000; // ms
const RETRY_START_WAIT_TIME = 5000; // ms
// Minimum time between two reloads of an iframe that shows the Supervisor's
// "401: Unauthorized" page, so an app that keeps failing can't loop
const UNAUTHORIZED_RELOAD_INTERVAL = 10000; // ms
// Body the Supervisor (aiohttp) sends for a request without a valid session
const UNAUTHORIZED_BODY = "401: Unauthorized";
// sessionStorage key where Grafana keeps the page to return to after a 401.
// Grafana stores it with the ingress path and adds that path again when it
// restores it, so it would open a page that doesn't exist.
const GRAFANA_REDIRECT_KEY = "redirectTo";

@customElement("ha-panel-app")
class HaPanelApp extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public panel!: PanelInfo<AppPanelConfig>;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @state() private _addon?: IngressAppInfo;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: function (this: HaPanelApp, ui) {
      return this._ui?.dockedSidebar === ui?.dockedSidebar &&
        this._ui?.kioskMode === ui?.kioskMode
        ? this._ui
        : ui && { dockedSidebar: ui.dockedSidebar, kioskMode: ui.kioskMode };
    },
  })
  private _ui?: AppPanelUi;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: ({ connection }) => connection,
  })
  private _connection?: Connection;

  @state() private _loadingMessage?: string;

  @state() private _kioskMode = false;

  @state() private _iframeLoaded = false;

  // Set when the addon signals (via subscribe-properties) that it handles the
  // safe-area insets itself. We then stop padding the iframe and forward the
  // inset values so the addon can draw into the safe area.
  @state() private _handleSafeArea = false;

  private _enabledKioskMode = false;

  private _sessionKeepAlive?: number;

  private _session?: { slug: string; session: string };

  private _sessionRefresh?: Promise<boolean>;

  private _readyConnection?: Connection;

  private _lastUnauthorizedReload = 0;

  private _fetchDataTimeout?: number;

  private _autoRetryUntil?: number;

  private _iframeRef = createRef<HTMLIFrameElement>();

  /**
   * iFrames can subscribe to Home Assistant specific updates
   */
  private _iframeSubscribeUpdates = false;

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);

    // Send property updates to iframe when narrow or route changes
    if (
      this._iframeSubscribeUpdates &&
      (changedProps.has("narrow") || changedProps.has("route"))
    ) {
      this._sendPropertiesToIframe();
    }
  }

  public connectedCallback() {
    super.connectedCallback();
    window.addEventListener("message", this._handleIframeMessage);
    window.addEventListener("resize", this._handleResize);
    document.addEventListener("visibilitychange", this._handleVisibility);
    document.addEventListener("resume", this._handleVisibility);
    this._attachReadyListener();
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("message", this._handleIframeMessage);
    window.removeEventListener("resize", this._handleResize);
    document.removeEventListener("visibilitychange", this._handleVisibility);
    document.removeEventListener("resume", this._handleVisibility);
    this._detachReadyListener();

    if (this._sessionKeepAlive) {
      clearInterval(this._sessionKeepAlive);
      this._sessionKeepAlive = undefined;
    }
    this._session = undefined;
    if (this._fetchDataTimeout) {
      clearTimeout(this._fetchDataTimeout);
      this._fetchDataTimeout = undefined;
    }
    if (this._enabledKioskMode) {
      fireEvent(window, "hass-kiosk-mode", { enable: false });
    }
  }

  protected render(): TemplateResult {
    if (!this._addon) {
      return html`<hass-loading-screen
        .message=${this._loadingMessage}
      ></hass-loading-screen>`;
    }

    // Make sure this all is 1 template so hiding toolbar doesn't reload iframe
    return html`
      ${
        !this._kioskMode &&
        (this.narrow || this._ui?.dockedSidebar === "always_hidden")
          ? html`
              <div class="header">
                <ha-icon-button
                  .label=${this._localize("ui.sidebar.sidebar_toggle")}
                  .path=${mdiMenu}
                  @click=${this._toggleMenu}
                ></ha-icon-button>
                <div class="main-title">${this._addon.name}</div>
              </div>
            `
          : nothing
      }
      <iframe
        class=${classMap({
          loaded: this._iframeLoaded,
          "kiosk-mode": this._kioskMode,
          "handle-safe-area": this._handleSafeArea,
        })}
        title=${this._addon.name}
        src=${this._addon.ingress_url!}
        @load=${this._checkLoaded}
        ${ref(this._iframeRef)}
      >
      </iframe>
      ${
        !this._iframeLoaded
          ? html`<hass-loading-screen
              class="loading-overlay"
              .message=${this._loadingMessage}
            ></hass-loading-screen>`
          : nothing
      }
    `;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);

    const oldUi = changedProps.get("_ui") as AppPanelUi | undefined;
    if (oldUi && this._ui && oldUi.kioskMode !== this._ui.kioskMode) {
      this._kioskMode = this._ui.kioskMode;
    }

    if (changedProps.has("_connection")) {
      this._attachReadyListener();
    }

    if (!changedProps.has("route") && !changedProps.has("panel")) {
      return;
    }

    const addon = this._getAddonSlug();

    const oldRoute = changedProps.has("route")
      ? (changedProps.get("route") as this["route"] | undefined)
      : this.route;
    const oldPanel = changedProps.has("panel")
      ? (changedProps.get("panel") as this["panel"] | undefined)
      : this.panel;
    const oldAddon = this._getAddonSlugFromRoutePanel(oldRoute, oldPanel);

    if (addon && addon !== oldAddon) {
      this._loadingMessage = undefined;
      this._iframeLoaded = false;
      // Reset state when switching apps
      if (this._enabledKioskMode) {
        fireEvent(window, "hass-kiosk-mode", { enable: false });
        this._enabledKioskMode = false;
      }
      this._iframeSubscribeUpdates = false;
      this._handleSafeArea = false;
      // The app may have been started just before the panel opened, for
      // example from the app info page. Wait for it before asking to retry.
      this._autoRetryUntil = Date.now() + START_WAIT_TIME;
      this._fetchData(addon);
    }
  }

  private _getAddonSlug(): string | undefined {
    return this._getAddonSlugFromRoutePanel(this.route, this.panel);
  }

  private _getAddonSlugFromRoutePanel(
    route?: Route,
    panel?: PanelInfo<AppPanelConfig>
  ): string | undefined {
    // First check panel config (for dedicated app panels)
    if (panel?.config?.addon) {
      return panel.config.addon;
    }
    // Fall back to route path (e.g., /app/core_configurator)
    if (route?.path) {
      const dividerPos = route.path.indexOf("/", 1);
      const slug =
        dividerPos === -1
          ? route.path.substring(1)
          : route.path.substring(1, dividerPos);
      if (slug) {
        return slug;
      }
    }
    return undefined;
  }

  private async _showErrorAndNavigateHome(title: string, text: string) {
    await this.updateComplete;
    await showAlertDialog(this, { title, text });
    await nextRender();
    navigate("/", { replace: true });
  }

  private async _fetchData(addonSlug: string) {
    const createSessionPromise = createHassioSession(
      this._api.callWS,
      addonSlug
    );
    // The app info checks below may return before the session is awaited,
    // and both fail when a non-admin opens an admin-only app
    createSessionPromise.catch(() => undefined);

    let addon: IngressAppInfo;

    try {
      addon = await fetchIngressAppInfo(this._api.callWS, addonSlug);
    } catch (err: any) {
      await this._showErrorAndNavigateHome(
        addonSlug,
        err?.code === "unauthorized"
          ? this._localize("ui.panel.app.error_app_unauthorized")
          : this._localize("ui.panel.app.error_loading_app", {
              error: extractApiErrorMessage(err),
            })
      );
      return;
    }

    if (this._getAddonSlug() !== addonSlug || !this.isConnected) {
      return;
    }

    if (!addon.version) {
      await this._showErrorAndNavigateHome(
        addon.name,
        this._localize("ui.panel.app.error_app_not_installed")
      );
      return;
    }

    if (!addon.ingress_url) {
      await this._showErrorAndNavigateHome(
        addon.name,
        this._localize("ui.panel.app.error_app_no_ingress")
      );
      return;
    }

    if (!addon.state || !["startup", "started"].includes(addon.state)) {
      await this.updateComplete;
      const confirm = await showConfirmationDialog(this, {
        text: this._localize("ui.panel.app.error_app_not_running"),
        title: addon.name,
        confirmText: this._localize("ui.panel.app.start_app"),
        dismissText: this._localize("ui.common.no"),
      });
      if (confirm) {
        try {
          this._loadingMessage = this._localize("ui.panel.app.app_starting");
          // Set auto-retry window for after starting the app
          this._autoRetryUntil = Date.now() + START_WAIT_TIME;
          await startHassioAddon(this._api.callWS, addonSlug);
          this._fetchData(addonSlug);
          return;
        } catch (_err) {
          await this._showErrorAndNavigateHome(
            addon.name,
            this._localize("ui.panel.app.error_starting_app")
          );
          return;
        }
      } else {
        await nextRender();
        navigate("/", { replace: true });
        return;
      }
    }

    if (addon.state === "startup") {
      // App is starting up, wait for it to start
      this._loadingMessage = this._localize("ui.panel.app.app_starting");

      this._fetchDataTimeout = window.setTimeout(() => {
        this._fetchData(addonSlug);
      }, 500);
      return;
    }

    if (addon.state !== "started") {
      return;
    }

    if (this._fetchDataTimeout) {
      clearTimeout(this._fetchDataTimeout);
      this._fetchDataTimeout = undefined;
    }

    let session: string;

    try {
      session = await createSessionPromise;
    } catch (err: any) {
      if (this._sessionKeepAlive) {
        clearInterval(this._sessionKeepAlive);
      }
      await this._showErrorAndNavigateHome(
        addon.name,
        this._localize("ui.panel.app.error_creating_session", {
          error: extractApiErrorMessage(err),
        })
      );
      return;
    }

    // Check if user navigated away while we were fetching
    if (this._getAddonSlug() !== addonSlug || !this.isConnected) {
      return;
    }

    if (this._sessionKeepAlive) {
      clearInterval(this._sessionKeepAlive);
    }
    this._session = { slug: addonSlug, session };
    this._sessionKeepAlive = window.setInterval(
      () => this._recoverSession(),
      60000
    );

    this._addon = addon;
  }

  // The keep-alive timer does not run while the device sleeps, so the session
  // may have expired by the time the page is visible again. Refresh it right
  // away instead of leaving the app unreachable until the next tick.
  // "resume" only fires in Chromium after a frozen page, other browsers rely
  // on "visibilitychange".
  private _handleVisibility = () => {
    if (!document.hidden) {
      this._recoverSession();
    }
  };

  // The refresh on visibilitychange is a websocket call. Messages are only
  // queued while the connection is suspended by the frontend itself. When the
  // OS has dropped the socket while the device slept (Android, Firefox), the
  // call fails with ERR_CONNECTION_LOST and nothing retries it until the next
  // keep-alive tick. Refresh again as soon as the connection is back.
  private _handleConnectionReady = () => {
    this._recoverSession();
  };

  private _attachReadyListener(): void {
    const connection = this._connection;
    if (this._readyConnection === connection) {
      return;
    }
    this._detachReadyListener();
    connection?.addEventListener("ready", this._handleConnectionReady);
    this._readyConnection = connection;
  }

  private _detachReadyListener(): void {
    this._readyConnection?.removeEventListener(
      "ready",
      this._handleConnectionReady
    );
    this._readyConnection = undefined;
  }

  // Refresh the session, then reload the iframe if the app was already
  // refused by the Supervisor while the session was expired. Apps such as
  // Frigate don't retry after a 401 and would stay on the error page.
  private async _recoverSession(): Promise<void> {
    if (!(await this._refreshSession())) {
      return;
    }
    if (this._iframeShowsUnauthorized()) {
      this._reloadUnauthorizedIframe();
    }
  }

  private _iframeShowsUnauthorized(): boolean {
    try {
      return (
        this._iframeRef.value?.contentDocument?.body?.textContent?.trim() ===
        UNAUTHORIZED_BODY
      );
    } catch (_err: any) {
      // The app navigated the iframe to another origin
      return false;
    }
  }

  private _reloadUnauthorizedIframe(): void {
    const now = Date.now();
    if (now - this._lastUnauthorizedReload < UNAUTHORIZED_RELOAD_INTERVAL) {
      return;
    }
    const iframeWindow = this._iframeRef.value?.contentWindow;
    if (!iframeWindow || !this._addon?.ingress_url) {
      return;
    }
    this._lastUnauthorizedReload = now;
    try {
      iframeWindow.sessionStorage.removeItem(GRAFANA_REDIRECT_KEY);
    } catch (_err: any) {
      // The iframe is on another origin or storage is blocked
    }
    // Go back to the app's entry page: the page that got the 401 may be one
    // the app only reaches by redirect (Frigate redirects to its login page).
    iframeWindow.location.replace(this._addon.ingress_url);
  }

  // Resolves to true when the session is valid afterwards.
  private _refreshSession = (): Promise<boolean> => {
    const current = this._session;
    if (!current) {
      return Promise.resolve(false);
    }
    if (this._sessionRefresh) {
      return this._sessionRefresh;
    }
    this._sessionRefresh = refreshHassioSession(
      this._api.callWS,
      current.slug,
      current.session
    )
      .then((session) => {
        // the panel may have switched to another app meanwhile
        if (this._session !== current) {
          return false;
        }
        this._session = { slug: current.slug, session };
        return true;
      })
      .catch((_err: any) => {
        // Connection to Home Assistant is gone, the "ready" listener or the
        // next keep-alive tick will retry
        return false;
      })
      .finally(() => {
        this._sessionRefresh = undefined;
      });
    return this._sessionRefresh;
  };

  private async _checkLoaded(ev: Event): Promise<void> {
    const iframe = ev.target as HTMLIFrameElement;

    const is502 =
      !!this._addon &&
      iframe.contentDocument?.body.textContent === "502: Bad Gateway";

    // While the app is still starting, reload the iframe silently behind the
    // loading screen instead of revealing the error page and tearing down
    // the panel.
    if (is502 && this._autoRetryUntil && Date.now() < this._autoRetryUntil) {
      this._reloadIframe();
      return;
    }

    this._iframeLoaded = true;

    // The app navigated while the session was expired, for example after the
    // device slept. Renew the session and load the app again.
    if (this._addon && this._iframeShowsUnauthorized()) {
      this._recoverSession();
      return;
    }

    if (!is502) {
      return;
    }

    // Retry window elapsed, ask the user whether to keep waiting.
    this._autoRetryUntil = undefined;

    await this.updateComplete;
    showConfirmationDialog(this, {
      text: this._localize("ui.panel.app.error_app_not_ready"),
      title: this._addon!.name,
      confirmText: this._localize("ui.panel.app.retry"),
      dismissText: this._localize("ui.common.no"),
      confirm: () => {
        // Set auto-retry window for a bit more time.
        this._autoRetryUntil = Date.now() + RETRY_START_WAIT_TIME;
        this._reloadIframe();
      },
    });
  }

  private async _reloadIframe(): Promise<void> {
    const addonSlug = this._addon!.slug;
    this._iframeLoaded = false;
    this._loadingMessage = this._localize("ui.panel.app.app_starting");
    await Promise.all([
      this.updateComplete,
      new Promise((resolve) => {
        setTimeout(resolve, 1000);
      }),
    ]);
    // Guard for user navigating away during the delay
    if (this._getAddonSlug() !== addonSlug) {
      return;
    }
    // Reload the iframe content in place so the loading screen stays up
    // without rebuilding the panel.
    const iframeWindow = this._iframeRef.value?.contentWindow;
    if (iframeWindow) {
      iframeWindow.location.reload();
    } else {
      this._fetchData(addonSlug);
    }
  }

  private _toggleMenu(): void {
    fireEvent(this, "hass-toggle-menu");
  }

  private _handleIframeMessage = (event: MessageEvent) => {
    if (event.source !== this._iframeRef.value?.contentWindow) {
      return;
    }
    const { type, ...data } = event.data;

    switch (type) {
      case "home-assistant/navigate":
        navigate(data.path, data.options);
        break;

      case "home-assistant/toggle-menu":
        this._toggleMenu();
        break;

      case "home-assistant/subscribe-properties":
        this._iframeSubscribeUpdates = true;
        // An addon can opt out of the container padding and take care of the
        // safe area itself; we then forward the inset values below.
        this._handleSafeArea = !!data.handleSafeArea;
        this._sendPropertiesToIframe();
        if (data.kioskMode && !this._ui?.kioskMode) {
          this._enabledKioskMode = true;
          fireEvent(window, "hass-kiosk-mode", { enable: true });
        }
        break;

      case "home-assistant/unsubscribe-properties":
        this._iframeSubscribeUpdates = false;
        this._handleSafeArea = false;
        if (this._enabledKioskMode) {
          fireEvent(window, "hass-kiosk-mode", { enable: false });
          this._enabledKioskMode = false;
        }
        break;
    }
  };

  // Safe-area insets can change on orientation change; keep a subscribing
  // addon in sync.
  private _handleResize = () => {
    if (this._iframeSubscribeUpdates) {
      this._sendPropertiesToIframe();
    }
  };

  private _sendPropertiesToIframe() {
    if (!this._iframeRef.value?.contentWindow) {
      return;
    }

    const styles = getComputedStyle(this);
    this._iframeRef.value.contentWindow.postMessage(
      {
        type: "home-assistant/properties",
        narrow: this.narrow,
        route: this._computeAppRoute(this.route, this.panel?.config?.addon),
        // Resolved insets so an addon that handles the safe area itself can
        // apply them. Vertical uses the raw insets, horizontal the content
        // variables (the docked sidebar already absorbs its side).
        safeAreaInsets: {
          top: styles.getPropertyValue("--safe-area-inset-top").trim(),
          right:
            styles.getPropertyValue("--safe-area-content-inset-right").trim() ||
            styles.getPropertyValue("--safe-area-inset-right").trim(),
          bottom: styles.getPropertyValue("--safe-area-inset-bottom").trim(),
          left:
            styles.getPropertyValue("--safe-area-content-inset-left").trim() ||
            styles.getPropertyValue("--safe-area-inset-left").trim(),
        },
      },
      "*"
    );
  }

  // A dedicated app panel already receives the app's route tail, only the
  // generic /app/<slug> panel still has the slug in its path.
  private _computeAppRoute = memoizeOne(
    (route: Route, addon?: string): Route =>
      addon ? route : computeRouteTail(route)
  );

  static styles = css`
    :host {
      display: block;
      height: 100%;
      position: relative;
    }

    hass-loading-screen.loading-overlay {
      position: absolute;
      inset: 0;
    }

    /* Keep the addon iframe clear of the device safe areas. CSS variables don't
       cross the iframe boundary, so this padding on the iframe element is the
       only way to inset the embedded document. Vertical uses the raw insets;
       horizontal uses the content variables, since the docked sidebar already
       absorbs the inset on its side (avoids doubling it). */
    iframe {
      display: block;
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      border: 0;
      background-color: var(--primary-background-color);
      opacity: 0;
      transition: opacity var(--ha-animation-duration-normal) ease;
      padding: var(--safe-area-inset-top)
        var(--safe-area-content-inset-right, var(--safe-area-inset-right))
        var(--safe-area-inset-bottom)
        var(--safe-area-content-inset-left, var(--safe-area-inset-left));
    }

    iframe.loaded {
      opacity: 1;
    }

    /* The addon takes care of the safe area itself (it receives the insets via
       postMessage), so drop the container padding to let it draw full-bleed. */
    iframe.handle-safe-area {
      padding: 0;
    }

    /* When the header is shown it already covers the top inset. */
    .header + iframe {
      padding-top: 0;
      height: calc(100% - 40px - var(--safe-area-inset-top, 0px));
    }

    .header {
      display: flex;
      align-items: center;
      font-size: var(--ha-font-size-l);
      height: calc(40px + var(--safe-area-inset-top, 0px));
      padding: var(--safe-area-inset-top)
        calc(
          16px +
            var(--safe-area-content-inset-right, var(--safe-area-inset-right))
        )
        0
        calc(
          16px +
            var(--safe-area-content-inset-left, var(--safe-area-inset-left))
        );
      pointer-events: none;
      background-color: var(--app-header-background-color);
      font-weight: var(--ha-font-weight-normal);
      color: var(--app-header-text-color, white);
      border-bottom: var(--app-header-border-bottom, none);
      box-sizing: border-box;
      --mdc-icon-size: 20px;
    }

    .main-title {
      margin-inline-start: var(--ha-space-6);
      line-height: var(--ha-line-height-condensed);
      flex-grow: 1;
    }
    .narrow .main-title {
      margin-inline-start: var(--ha-space-2);
    }

    ha-icon-button {
      pointer-events: auto;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-app": HaPanelApp;
  }
}
