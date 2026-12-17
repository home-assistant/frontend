import type { ContextType } from "@lit/context";
import deepFreeze from "deep-freeze";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { navigate, replaceCurrentUrl } from "../../common/navigate";
import type { LocalizeFunc } from "../../common/translations/localize";
import { constructUrlCurrentPath } from "../../common/url/construct-url";
import {
  addSearchParam,
  removeSearchParam,
} from "../../common/url/search-params";
import { debounce } from "../../common/util/debounce";
import { deepEqual } from "../../common/util/deep-equal";
import "../../components/ha-button";
import {
  apiContext,
  connectionContext,
  internationalizationContext,
  registriesContext,
} from "../../data/context";
import { domainToName } from "../../data/integration";
import { subscribeLovelaceUpdates } from "../../data/lovelace";
import { normalizeLovelaceConfig } from "../../data/lovelace/config/normalize";
import type {
  LovelaceConfig,
  LovelaceRawConfig,
} from "../../data/lovelace/config/types";
import {
  fetchConfig,
  isStrategyDashboard,
  saveConfig,
} from "../../data/lovelace/config/types";
import { fetchResources } from "../../data/lovelace/resource";
import { LOVELACE_PANEL } from "../../data/panel";
import type { WindowWithPreloads } from "../../data/preloads";
import "../../layouts/hass-error-screen";
import type { ShowToastParams } from "../../managers/notification-manager";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
  PanelInfo,
  Route,
} from "../../types";
import { showToast } from "../../util/toast";
import { loadLovelaceResources } from "./common/load-resources";
import { showSaveDialog } from "./editor/show-save-config-dialog";
import "./components/hui-dashboard-loading";
import type { HuiDashboardLoading } from "./components/hui-dashboard-loading";
import "./hui-root";
import { generateLovelaceDashboardStrategy } from "./strategies/get-strategy";
import { StrategyDependenciesController } from "./strategies/strategy-dependencies-controller";
import type { Lovelace } from "./types";
import { generateDefaultView } from "./views/default-view";
import { fetchDashboards } from "../../data/lovelace/dashboard";

(window as any).loadCardHelpers = () => import("./custom-card-helpers");

interface LovelacePanelConfig {
  mode: "yaml" | "storage";
}

const EXTERNALLY_UPDATED_TOAST_ID = "lovelace-externally-updated";

/* How long the cards' skeletons show straight away after the dashboard's
   skeleton, long enough for the cards to have been made */
const SKELETON_CARRY_ON_TIME = 2000;

let editorLoaded = false;
let resourcesLoaded = false;

@customElement("ha-panel-lovelace")
export class LovelacePanel extends LitElement {
  @property({ attribute: false }) public panel?: PanelInfo<
    LovelacePanelConfig | undefined
  >;

  private _hass?: HomeAssistant;

  @query("hui-root") private _huiRoot?: HTMLElement & { hass?: HomeAssistant };

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    const oldHass = this._hass;
    this._hass = hass;
    if (this._huiRoot) {
      this._huiRoot.hass = hass;
    }
    if (oldHass && hass) {
      this._strategyDependencies.hassUpdated(oldHass, hass);
    }
  }

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route?: Route;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: registriesContext,
    subscribe: true,
    transform: ({ entities, devices, areas }) =>
      Boolean(entities && devices && areas),
  })
  private _registriesReady = false;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  private _strategyDependencies = new StrategyDependenciesController(this, {
    onRegenerate: () => this._debounceRegenerateStrategy(),
  });

  @state() private _panelState: "loading" | "loaded" | "error" | "yaml-editor" =
    "loading";

  @state() private _errorMsg?: string;

  @state() private lovelace?: Lovelace;

  private _ignoreNextUpdateEvent = false;

  private _fetchConfigOnConnect = false;

  private _unsubUpdates?: Promise<UnsubscribeFunc>;

  private _loading = false;

  @query("hui-dashboard-loading")
  private _loadingScreen?: HuiDashboardLoading;

  /* Set for a moment after the dashboard's skeleton gave way to its cards */
  @state() private _skeletonCarriesOn = false;

  private _skeletonCarryOnTimeout?: number;

  public connectedCallback(): void {
    super.connectedCallback();
    if (this._fetchConfigOnConnect) {
      // Config was changed when we were not at the lovelace panel
      this._fetchConfigOnConnect = false;
      this._fetchConfig(false);
    } else if (this.lovelace && this.lovelace.locale !== this._i18n.locale) {
      // language has been changed, rebuild UI
      this._setLovelaceConfig(
        this.lovelace.config,
        this.lovelace.rawConfig,
        this.lovelace.mode
      );
    }
    window.addEventListener("connection-status", this._handleConnectionStatus);
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    // The "lovelace" panel is cached by the panel resolver, stay subscribed so
    // we refetch its config when it is shown again.
    if (this.urlPath !== LOVELACE_PANEL && this._unsubUpdates) {
      this._unsubUpdates.then((unsub) => unsub());
      this._unsubUpdates = undefined;
    }
    // reload lovelace on reconnect so we are sure we have the latest config
    window.removeEventListener(
      "connection-status",
      this._handleConnectionStatus
    );
  }

  protected render(): TemplateResult | undefined {
    const panelState = this._panelState;

    if (panelState === "loaded") {
      return html`
        <hui-root
          .panel=${this.panel}
          .hass=${this.hass}
          .lovelace=${this.lovelace}
          .route=${this.route}
          .narrow=${this.narrow}
          style=${styleMap({
            "--ha-skeleton-overlay-appear": this._skeletonCarriesOn
              ? "none"
              : undefined,
          })}
          @config-refresh=${this._forceFetchConfig}
        ></hui-root>
      `;
    }

    if (panelState === "error") {
      return html`
        <hass-error-screen
          title=${domainToName(this._i18n.localize, "lovelace")}
          .error=${this._errorMsg}
        >
          <ha-button @click=${this._forceFetchConfig}>
            ${this._i18n.localize("ui.panel.lovelace.reload_lovelace")}
          </ha-button>
        </hass-error-screen>
      `;
    }

    if (panelState === "yaml-editor") {
      return html`
        <hui-editor
          .narrow=${this.narrow}
          .lovelace=${this.lovelace}
          .closeEditor=${this._closeEditor}
        ></hui-editor>
      `;
    }

    return html`
      <hui-dashboard-loading
        .narrow=${this.narrow}
        .layoutKey=${`${this.urlPath}/${this.route?.path.split("/")[1] ?? ""}`}
      ></hui-dashboard-loading>
    `;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("lovelace")) {
      if (this.lovelace && isStrategyDashboard(this.lovelace.rawConfig)) {
        this._strategyDependencies.setStrategy(
          "dashboard",
          this.lovelace.rawConfig.strategy
        );
      } else {
        this._strategyDependencies.clear();
      }
    }
    if (!this.lovelace && this._panelState !== "error" && !this._loading) {
      this._fetchConfig(false);
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>): void {
    super.firstUpdated(changedProps);
    if (!this._unsubUpdates) {
      this._subscribeUpdates();
    }
  }

  private _debounceRegenerateStrategy = debounce(
    () => this._regenerateStrategyConfig(),
    200
  );

  private async _regenerateStrategyConfig() {
    if (!this.hass || !this.lovelace) {
      return;
    }

    const rawConf = this.lovelace.rawConfig;

    if (!isStrategyDashboard(rawConf)) {
      return;
    }

    try {
      const conf = await generateLovelaceDashboardStrategy(rawConf, this.hass!);
      this._setLovelaceConfig(conf, rawConf, "generated");
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error(err);
    }
  }

  private _handleConnectionStatus = (ev) => {
    // reload lovelace on reconnect so we are sure we have the latest config
    if (ev.detail === "connected") {
      this._fetchConfig(false);
    }
  };

  private async _subscribeUpdates() {
    this._unsubUpdates = subscribeLovelaceUpdates(
      this._connection.connection,
      this.urlPath,
      () => this._lovelaceChanged()
    );
  }

  private _closeEditor = () => {
    this._panelState = "loaded";
  };

  private _lovelaceChanged() {
    if (this._ignoreNextUpdateEvent) {
      this._ignoreNextUpdateEvent = false;
      return;
    }
    if (!this.isConnected) {
      // We can't fire events from an element that is not connected
      // Make sure we fetch the config as soon as the user goes back to Lovelace
      this._fetchConfigOnConnect = true;
      return;
    }
    if (!this.lovelace?.editMode && this._panelState !== "yaml-editor") {
      this._fetchConfig(false);
      return;
    }
    showToast(this, {
      id: EXTERNALLY_UPDATED_TOAST_ID,
      message: this._i18n.localize(
        "ui.panel.lovelace.externally_updated_toast.message"
      ),
      action: {
        action: () => this._fetchConfig(false),
        text: this._i18n.localize("ui.common.refresh"),
      },
      duration: -1,
      dismissable: false,
    });
  }

  public get urlPath() {
    return this.panel!.url_path;
  }

  private _forceFetchConfig() {
    this._fetchConfig(true);
  }

  private _redirectToHome() {
    // Keeps the query and any open dialog: a more-info deep link may be
    // restored from the URL around this redirect.
    navigate(`/home${location.search}`, { replace: true, keepDialogs: true });
  }

  private async _fetchConfig(forceDiskRefresh: boolean) {
    this._loading = true;

    let conf: LovelaceConfig;
    let rawConf: LovelaceRawConfig | undefined;
    const confMode = this.panel!.config?.mode;

    // If no mode, redirect to /home as there is no "lovelace" dashboard
    if (!confMode) {
      this._redirectToHome();
      return;
    }

    let confProm: Promise<LovelaceRawConfig> | undefined;
    const preloadWindow = window as WindowWithPreloads;

    // On first load, we speed up loading page by having LL promise ready
    if (preloadWindow.llConfProm) {
      if (preloadWindow.llConfUrlPath === this.urlPath) {
        confProm = preloadWindow.llConfProm;
      }
      preloadWindow.llConfProm = undefined;
    }
    if (!resourcesLoaded) {
      resourcesLoaded = true;
      const fetchDashboardResources = () =>
        fetchResources(this._connection.connection);
      const resourcesProm =
        preloadWindow.llResProm?.catch(fetchDashboardResources) ??
        fetchDashboardResources();
      resourcesProm.then((resources) =>
        loadLovelaceResources(resources, this._connection.hassUrl)
      );
    }
    // Refreshing a YAML config can trigger an update event. We will ignore
    // all update events while fetching the config and for 2 seconds after the config is back.
    // We ignore because we already have the latest config.
    if (confMode === "yaml") {
      this._ignoreNextUpdateEvent = true;
    }

    const fetchDashboardConfig = () =>
      fetchConfig(this._connection.connection, this.urlPath, forceDiskRefresh);
    // The preload is the config of the dashboard in the URL. Fetch it again if
    // it failed, for example because the connection dropped before it came back.
    confProm = confProm?.catch(fetchDashboardConfig) ?? fetchDashboardConfig();

    try {
      rawConf = await confProm;

      // If strategy defined, apply it here.
      if (isStrategyDashboard(rawConf)) {
        if (!this._registriesReady) {
          // We need these to generate a dashboard, wait for them
          return;
        }
        conf = await generateLovelaceDashboardStrategy(rawConf, this.hass!);
      } else {
        conf = rawConf;
      }
    } catch (err: any) {
      if (err.code !== "config_not_found") {
        // eslint-disable-next-line
        console.log(err);
        this._panelState = "error";
        this._errorMsg = err.message;
        return;
      }

      // If there is no dashboard called "lovelace", redirect to /home
      if (this.urlPath === "lovelace") {
        const dashboards = await fetchDashboards(this._api.callWS);
        const dashboard = dashboards.find((d) => d.url_path === "lovelace");
        if (!dashboard) {
          this._redirectToHome();
          return;
        }
      }
      // Config not found, create a default one
      conf = this._generateDefaultConfig(this._i18n.localize);
      rawConf = conf;
    } finally {
      this._loading = false;
      // Ignore updates for another 2 seconds.
      if (confMode === "yaml") {
        setTimeout(() => {
          this._ignoreNextUpdateEvent = false;
        }, 2000);
      }
    }

    if (this._loadingScreen?.skeletonShowing) {
      // The cards' skeletons take over from the dashboard's own straight away
      // rather than waiting as they usually do, which would leave a gap
      clearTimeout(this._skeletonCarryOnTimeout);
      this._skeletonCarriesOn = true;
      this._skeletonCarryOnTimeout = window.setTimeout(() => {
        this._skeletonCarriesOn = false;
      }, SKELETON_CARRY_ON_TIME);
    }

    this._panelState =
      this._panelState === "yaml-editor" ? this._panelState : "loaded";

    // Keep the cached views on reconnect. A strategy can produce different
    // views even when its configuration hasn't changed.
    if (
      !forceDiskRefresh &&
      this.lovelace?.mode === confMode &&
      this.lovelace.urlPath === this.urlPath &&
      this.lovelace.locale === this._i18n.locale &&
      deepEqual(this.lovelace.rawConfig, rawConf, { compareKeyOrder: true }) &&
      (!isStrategyDashboard(rawConf) ||
        deepEqual(this.lovelace.config, normalizeLovelaceConfig(conf), {
          compareKeyOrder: true,
        }))
    ) {
      return;
    }

    this._setLovelaceConfig(conf, rawConf, confMode);
  }

  private _normalizeLovelaceConfig(config: LovelaceRawConfig) {
    const normalizedConfig = normalizeLovelaceConfig(config);
    return deepFreeze(normalizedConfig);
  }

  private _setLovelaceConfig(
    config: LovelaceConfig,
    rawConfig: LovelaceRawConfig,
    mode: Lovelace["mode"]
  ) {
    config = this._normalizeLovelaceConfig(config);
    const urlPath = this.urlPath;
    this.lovelace = {
      config,
      rawConfig,
      mode,
      urlPath: this.urlPath,
      editMode: this.lovelace ? this.lovelace.editMode : false,
      locale: this._i18n.locale,
      enableFullEditMode: () => {
        if (!editorLoaded) {
          editorLoaded = true;
          import("./hui-editor");
        }
        this._panelState = "yaml-editor";
      },
      setEditMode: (editMode: boolean) => {
        // If the dashboard is generated (default dashboard)
        // Propose to take control of it
        if (
          this.lovelace!.mode === "generated" &&
          editMode &&
          this.panel?.config
        ) {
          showSaveDialog(this, {
            lovelace: this.lovelace!,
            mode: this.panel!.config.mode,
            narrow: this.narrow!,
          });
          return;
        }

        // If we use a strategy for dashboard, we cannot show the edit UI
        // So go straight to the YAML editor
        if (isStrategyDashboard(this.lovelace!.rawConfig) && editMode) {
          this.lovelace!.enableFullEditMode();
          return;
        }

        this._updateLovelace({ editMode });
      },
      saveConfig: async (newConfig: LovelaceRawConfig): Promise<void> => {
        const {
          config: previousConfig,
          rawConfig: previousRawConfig,
          mode: previousMode,
        } = this.lovelace!;
        newConfig = this._normalizeLovelaceConfig(newConfig);
        let conf: LovelaceConfig;
        // If strategy defined, apply it here.
        if (isStrategyDashboard(newConfig)) {
          conf = this._normalizeLovelaceConfig(
            await generateLovelaceDashboardStrategy(newConfig, this.hass!)
          );
        } else {
          conf = newConfig;
        }
        try {
          // Optimistic update
          this._updateLovelace({
            config: conf,
            rawConfig: newConfig,
            mode: "storage",
          });
          this._ignoreNextUpdateEvent = true;
          await saveConfig(this._api.callWS, urlPath, newConfig);
        } catch (err: any) {
          // eslint-disable-next-line
          console.error(err);
          // Rollback the optimistic update
          this._updateLovelace({
            config: previousConfig,
            rawConfig: previousRawConfig,
            mode: previousMode,
          });
          throw err;
        }
      },
      deleteConfig: async (): Promise<void> => {
        const {
          config: previousConfig,
          rawConfig: previousRawConfig,
          mode: previousMode,
        } = this.lovelace!;
        try {
          const defaultConfig = this._generateDefaultConfig(
            this._i18n.localize
          );
          // Optimistic update
          this._updateLovelace({
            config: defaultConfig,
            rawConfig: defaultConfig,
            mode: "storage",
          });
          this._ignoreNextUpdateEvent = true;
          await saveConfig(this._api.callWS, urlPath, defaultConfig);
        } catch (err: any) {
          // eslint-disable-next-line
          console.error(err);
          // Rollback the optimistic update
          this._updateLovelace({
            config: previousConfig,
            rawConfig: previousRawConfig,
            mode: previousMode,
          });
          throw err;
        }
      },
      showToast: (params: ShowToastParams) => showToast(this, params),
    };
  }

  private _generateDefaultConfig = memoizeOne(
    (localize: LocalizeFunc): LovelaceConfig => ({
      views: [generateDefaultView(localize, true)],
    })
  );

  private _updateLovelace(props: Partial<Lovelace>) {
    this.lovelace = {
      ...this.lovelace!,
      ...props,
    };

    if ("editMode" in props) {
      replaceCurrentUrl(
        constructUrlCurrentPath(
          props.editMode
            ? addSearchParam({ edit: "1" })
            : removeSearchParam("edit")
        )
      );
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-lovelace": LovelacePanel;
  }
}
