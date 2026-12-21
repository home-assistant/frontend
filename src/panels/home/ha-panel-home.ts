import type { ContextType } from "@lit/context";
import { ResizeController } from "@lit-labs/observers/resize-controller";
import { mdiPencil } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import type { Connection } from "home-assistant-js-websocket";
import { atLeastVersion } from "../../common/config/version";
import { consume } from "../../common/decorators/consume";
import { navigate } from "../../common/navigate";
import { debounce } from "../../common/util/debounce";
import { deepEqual } from "../../common/util/deep-equal";
import "../../components/ha-button";
import "../../components/ha-svg-icon";
import { updateAreaRegistryEntry } from "../../data/area/area_registry";
import { ConnectionSubscriptionController } from "../../data/connection-subscription-controller";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
  registriesContext,
  uiContext,
} from "../../data/context";
import { updateDeviceRegistryEntry } from "../../data/device/device_registry";
import {
  fetchFrontendSystemData,
  saveFrontendSystemData,
  subscribeFrontendSystemData,
  type HomeFrontendSystemData,
} from "../../data/frontend";
import type { LovelaceDashboardStrategyConfig } from "../../data/lovelace/config/types";
import { hasLegacyOverviewPanel } from "../../data/panel";
import { mdiHomeAssistant } from "../../resources/home-assistant-logo-svg";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  PanelInfo,
  Route,
} from "../../types";
import { showToast } from "../../util/toast";
import { showAreaRegistryDetailDialog } from "../config/areas/show-dialog-area-registry-detail";
import { showDeviceRegistryDetailDialog } from "../config/devices/device-registry-detail/show-dialog-device-registry-detail";
import { showAddIntegrationDialog } from "../config/integrations/show-add-integration-dialog";
import "../lovelace/hui-root";
import type { ExtraActionItem } from "../lovelace/hui-root";
import { generateLovelaceDashboardStrategy } from "../lovelace/strategies/get-strategy";
import { StrategyDependenciesController } from "../lovelace/strategies/strategy-dependencies-controller";
import type { Lovelace } from "../lovelace/types";
import { showEditHomeDialog } from "./dialogs/show-dialog-edit-home";
import { showNewOverviewDialog } from "./dialogs/show-dialog-new-overview";

const HOME_SYSTEM_DATA_KEYS = [
  "security",
  "maintenance",
  "climate",
  "light",
] as const;

type HomeSystemDataKey = (typeof HOME_SYSTEM_DATA_KEYS)[number];

type HomeSystemData = { [K in HomeSystemDataKey]: FrontendSystemData[K] };

@customElement("ha-panel-home")
class PanelHome extends LitElement {
  private _hass!: HomeAssistant;

  @query("hui-root") private _huiRoot?: HTMLElement & { hass?: HomeAssistant };

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant {
    return this._hass;
  }

  public set hass(hass: HomeAssistant) {
    const oldHass = this._hass;
    this._hass = hass;
    if (this._huiRoot) {
      this._huiRoot.hass = hass;
    }
    if (oldHass && hass) {
      this._strategyDependencies.hassUpdated(oldHass, hass);
    }
  }

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public route?: Route;

  @property({ attribute: false }) public panel?: PanelInfo;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ panels }) => !!panels && hasLegacyOverviewPanel(panels),
  })
  private _hasLegacyOverview = false;

  @consume({
    context: connectionContext,
    subscribe: true,
    transform: ({ connection }) => connection,
  })
  private _connection!: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state() private _lovelace?: Lovelace;

  @state() private _config?: HomeFrontendSystemData;

  @state() private _systemData: HomeSystemData = {
    security: {},
    maintenance: {},
    climate: {},
    light: {},
  };

  @state() private _extraActionItems?: ExtraActionItem[];

  @query(".banner") private _banner?: HTMLElement;

  private _loadConfigPromise?: Promise<void>;

  private _systemDataRevisions: Record<HomeSystemDataKey, number> = {
    security: 0,
    maintenance: 0,
    climate: 0,
    light: 0,
  };

  constructor() {
    super();
    HOME_SYSTEM_DATA_KEYS.forEach((key) => {
      new ConnectionSubscriptionController(this, {
        subscribe: (connection) => this._subscribeSystemData(connection, key),
      });
    });
  }

  private _subscribeSystemData<K extends HomeSystemDataKey>(
    connection: Connection,
    key: K
  ) {
    return subscribeFrontendSystemData(connection, key, ({ value }) => {
      this._systemDataRevisions[key]++;
      const config = value || {};
      if (deepEqual(config, this._systemData[key])) {
        return;
      }
      this._systemData = { ...this._systemData, [key]: config };
      if (this.hasUpdated) {
        this._setLovelace();
      }
    });
  }

  private async _loadSystemData<K extends HomeSystemDataKey>(key: K) {
    const revision = this._systemDataRevisions[key];
    let config: FrontendSystemData[K] | null = null;
    try {
      config = await fetchFrontendSystemData(this._connection, key);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`Failed to load ${key} configuration:`, err);
    }
    if (revision === this._systemDataRevisions[key]) {
      this._systemData = { ...this._systemData, [key]: config || {} };
    }
  }

  private get _showBanner(): boolean {
    // Don't show until the config loaded or if already dismissed
    if (!this._config || this._config.welcome_banner_dismissed) {
      return false;
    }
    // Don't show if HA is not running
    if (this._hassConfig.config?.state !== "RUNNING") {
      return false;
    }
    // Show banner only for users who:
    // 1. Were onboarded before 2026.2 (or have no onboarded_version)
    // 2. Don't have a custom "lovelace" dashboard (old overview)
    const onboardedVersion = this._hassConfig.systemData?.onboarded_version;
    const isNewInstance =
      onboardedVersion && atLeastVersion(onboardedVersion, 2026, 2);
    return !isNewInstance && !this._hasLegacyOverview;
  }

  private _strategyDependencies = new StrategyDependenciesController(this, {
    getHass: () => this._hass,
    onRegenerate: () => this._debounceRegenerateStrategy(),
    regenerateOnRunning: false,
  });

  private _bannerHeight = new ResizeController(this, {
    target: null,
    callback: (entries) =>
      (entries[0]?.target as HTMLElement | undefined)?.offsetHeight ?? 0,
  });

  public willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    // Initial setup
    if (!this.hasUpdated) {
      this._strategyDependencies.setStrategy(
        "dashboard",
        this._strategyConfig.strategy
      );
      this._setup();
      return;
    }

    if (changedProps.has("route")) {
      this._updateExtraActionItems();
    }

    const coreState = this._hassConfig.config?.state;

    // Home Assistant just started: run the full setup
    if (changedProps.has("_hassConfig")) {
      const oldState = (
        changedProps.get("_hassConfig") as HomeAssistantConfig | undefined
      )?.config?.state;
      if (oldState && oldState !== "RUNNING" && coreState === "RUNNING") {
        this._setup();
        return;
      }
    }

    // Locale changed: regenerate to refresh translated content
    if (changedProps.has("_i18n")) {
      const oldI18n = changedProps.get("_i18n") as
        HomeAssistantInternationalization | undefined;
      if (oldI18n && oldI18n.localize !== this._i18n.localize) {
        this._setLovelace();
      }
    }
  }

  private async _setup() {
    void import("../lovelace/strategies/home/home-dashboard-strategy").catch(
      () => undefined
    );
    void import("../lovelace/strategies/home/home-overview-view-strategy")
      .then(({ preloadHomeEnergyPreferences }) => {
        const path = this.route?.path?.split("/")[1];
        return !path || path === "overview"
          ? preloadHomeEnergyPreferences(
              this._hassConfig.config,
              this._connection,
              this._api.callWS
            )
          : undefined;
      })
      .catch(() => undefined);
    void import("../lovelace/views/hui-sections-view").catch(() => undefined);

    this._updateExtraActionItems();
    this._loadConfigPromise = this._loadConfig();
    await this._loadConfigPromise;
    this._setLovelace();
  }

  private async _loadConfig() {
    const [translationsResult, homeResult] = await Promise.allSettled([
      this._i18n.loadFragmentTranslation("lovelace"),
      fetchFrontendSystemData(this._connection, "home"),
      ...HOME_SYSTEM_DATA_KEYS.map((key) => this._loadSystemData(key)),
    ]);

    if (translationsResult.status === "rejected") {
      // eslint-disable-next-line no-console
      console.error(
        "Failed to load Lovelace translations:",
        translationsResult.reason
      );
    }

    if (homeResult.status === "rejected") {
      // eslint-disable-next-line no-console
      console.error("Failed to load home configuration:", homeResult.reason);
      this._config = undefined;
    } else {
      this._config = homeResult.value || {};
    }
  }

  private _debounceRegenerateStrategy = debounce(
    () => this._regenerateStrategyConfig(),
    200
  );

  private _regenerateStrategyConfig() {
    // If on an area view that no longer exists, redirect to overview
    const path = this.route?.path?.split("/")[1];
    if (path?.startsWith("areas-")) {
      const areaId = path.replace("areas-", "");
      if (!this._registries.areas?.[areaId]) {
        navigate("/home");
        return;
      }
    }
    this._setLovelace();
  }

  private _updateExtraActionItems() {
    const path = this.route?.path?.split("/")[1];

    if (path?.startsWith("areas-")) {
      this._extraActionItems = [
        {
          icon: mdiPencil,
          labelKey: "ui.panel.lovelace.menu.edit_area",
          action: this._editArea,
        },
      ];
    } else if (!path || path === "overview") {
      this._extraActionItems = [
        {
          icon: mdiPencil,
          labelKey: "ui.panel.lovelace.menu.edit_overview",
          action: this._editHome,
        },
      ];
    } else {
      this._extraActionItems = undefined;
    }
  }

  private _editHome = () => {
    showEditHomeDialog(this, {
      config: this._config ?? {},
      saveConfig: async (config) => {
        await this._saveConfig(config);
      },
    });
  };

  private _editArea = async () => {
    const path = this.route?.path?.split("/")[1];
    if (!path?.startsWith("areas-")) {
      return;
    }
    const areaId = path.replace("areas-", "");
    const area = this._registries.areas?.[areaId];
    if (!area) {
      return;
    }
    await this._i18n.loadFragmentTranslation("config");
    showAreaRegistryDetailDialog(this, {
      entry: area,
      updateEntry: (values) =>
        updateAreaRegistryEntry(this._api.callWS, areaId, values),
    });
  };

  private _handleLLCustomEvent = (ev: Event) => {
    const detail = (ev as CustomEvent).detail;
    if (detail.home_panel) {
      const { type } = detail.home_panel;
      switch (type) {
        case "assign_area": {
          const { device_id } = detail.home_panel;
          this._showAssignAreaDialog(device_id);
          break;
        }
        case "add_integration": {
          this._showAddIntegrationDialog();
          break;
        }
      }
    }
  };

  private async _showAddIntegrationDialog() {
    await this._i18n.loadFragmentTranslation("config");
    showAddIntegrationDialog(this, { navigateToResult: false });
  }

  private _showAssignAreaDialog(deviceId: string) {
    const device = this._registries.devices?.[deviceId];
    if (!device) {
      return;
    }
    showDeviceRegistryDetailDialog(this, {
      device,
      updateEntry: async (updates) => {
        await updateDeviceRegistryEntry(this._api.callWS, deviceId, updates);
      },
    });
  }

  protected render() {
    if (!this._lovelace) {
      return nothing;
    }

    const huiRootStyle = styleMap({
      "--view-container-padding-top": this._bannerHeight.value
        ? `${this._bannerHeight.value}px`
        : undefined,
    });

    return html`
      ${this._renderBanner()}
      <hui-root
        .hass=${this.hass}
        .narrow=${this.narrow}
        .lovelace=${this._lovelace}
        .route=${this.route}
        .panel=${this.panel}
        no-edit
        .extraActionItems=${this._extraActionItems}
        @ll-custom=${this._handleLLCustomEvent}
        style=${huiRootStyle}
      ></hui-root>
    `;
  }

  private _renderBanner() {
    if (!this._showBanner) {
      return nothing;
    }

    return html`
      <div class="banner">
        <div class="banner-content">
          <ha-svg-icon .path=${mdiHomeAssistant}></ha-svg-icon>
          <span class="banner-text">
            ${this._i18n.localize("ui.panel.home.banner.welcome_message")}
          </span>
        </div>
        <div class="banner-actions">
          <ha-button size="s" appearance="filled" @click=${this._learnMore}>
            ${this._i18n.localize("ui.panel.home.banner.learn_more")}
          </ha-button>
        </div>
      </div>
    `;
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_showBanner") || changedProps.has("_lovelace")) {
      if (this._banner) {
        this._bannerHeight.observe(this._banner);
      }
    }
  }

  private _learnMore() {
    showNewOverviewDialog(this, {
      dismiss: async () => {
        if (!this._config) {
          return;
        }
        const newConfig = {
          ...this._config,
          welcome_banner_dismissed: true,
        };
        this._config = newConfig;
        await saveFrontendSystemData(this._connection, "home", newConfig);
      },
    });
  }

  private get _strategyConfig(): LovelaceDashboardStrategyConfig {
    return {
      strategy: {
        type: "home",
        alert_entities: this._systemData.security.alert_entities,
        maintenance_hidden_entities: this._systemData.maintenance.hidden,
        climate_hidden_entities: this._systemData.climate.hidden,
        light_hidden_entities: this._systemData.light.hidden,
        security_hidden_entities: this._systemData.security.hidden,
        favorite_entities: this._config?.favorite_entities,
        home_panel: true,
        hide_welcome_message: this._config?.hide_welcome_message,
        hide_suggested_entities: this._config?.hide_suggested_entities,
        shortcuts: this._config?.shortcuts,
      },
    };
  }

  private async _setLovelace() {
    if (this._loadConfigPromise) {
      await this._loadConfigPromise;
    }
    const config = await generateLovelaceDashboardStrategy(
      this._strategyConfig,
      this.hass
    );

    this._lovelace = {
      config: config,
      rawConfig: config,
      editMode: false,
      urlPath: "home",
      mode: "generated",
      locale: this._i18n.locale,
      enableFullEditMode: () => undefined,
      saveConfig: async () => undefined,
      deleteConfig: async () => undefined,
      setEditMode: () => undefined,
      showToast: () => undefined,
    };
  }

  private async _saveConfig(config: HomeFrontendSystemData): Promise<void> {
    try {
      await saveFrontendSystemData(this._connection, "home", config);
      this._config = config || {};
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error("Failed to save home configuration:", err);
      showToast(this, {
        message: this._i18n.localize("ui.panel.home.editor.save_failed"),
        duration: 0,
        dismissable: true,
      });
      return;
    }
    showToast(this, {
      message: this._i18n.localize("ui.common.successfully_saved"),
    });
    this._setLovelace();
  }

  static readonly styles: CSSResultGroup = css`
    :host {
      display: block;
    }
    .banner {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      padding: var(--ha-space-2) var(--ha-space-4);
      background-color: var(--primary-color);
      color: var(--text-primary-color);
      gap: var(--ha-space-2);
      position: fixed;
      top: calc(var(--header-height, 56px) + var(--safe-area-inset-top, 0px));
      left: var(--ha-sidebar-width, 0px);
      right: 0;
      z-index: 5;
    }
    .banner-content {
      display: flex;
      align-items: center;
      gap: var(--ha-space-2);
      flex: 1;
      min-width: 200px;
    }
    .banner ha-svg-icon {
      --mdc-icon-size: 24px;
      flex-shrink: 0;
    }
    .banner-text {
      font-size: 14px;
      font-weight: 500;
    }
    .banner-actions {
      display: flex;
      flex: none;
      gap: var(--ha-space-2);
      align-items: center;
      margin-inline-start: auto;
    }
    .banner-actions ha-button::part(base) {
      text-wrap: nowrap;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-home": PanelHome;
  }
}
