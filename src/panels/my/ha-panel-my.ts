import { sanitizeUrl } from "@braintree/sanitize-url";
import type { ContextType } from "@lit/context";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import {
  protocolIntegrationPicked,
  PROTOCOL_INTEGRATIONS,
} from "../../common/integrations/protocolIntegrationPicked";
import { navigate } from "../../common/navigate";
import {
  createSearchParam,
  extractSearchParamsObject,
} from "../../common/url/search-params";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../data/context";
import { domainToName } from "../../data/integration";
import "../../layouts/hass-error-screen";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  Route,
} from "../../types";
import { documentationUrl } from "../../util/documentation-url";

// When a user presses "m", the user is redirected to the first redirect
// for which holds true currentPath.startsWith(redirect.redirect)
// That's why redirects should be sorted with more specific ones first
// Or else pressing "M" will link to the higher level page.

// The users table reads these from the link
const usersTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
} satisfies Redirect["params"];

// The Bluetooth monitor tables read these from the link
const bluetoothTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
} satisfies Redirect["params"];

// The DHCP, SSDP and Zeroconf discovery tables read these from the link
const discoveryTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
} satisfies Redirect["params"];

// The Marketplace tabs with a table read these from the link
const marketplaceTableParams = {
  search: "string?",
  type: "string?",
  status: "string?",
  source: "string?",
  integration_category: "string?",
  connectivity: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
} satisfies Redirect["params"];

// The labels table reads these from the link
const labelsTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
} satisfies Redirect["params"];

// The helpers table reads these from the link
const helpersTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
  floor: "string?",
  area: "string?",
  device: "string?",
  label: "string?",
  category: "string?",
  assistants: "string?",
} satisfies Redirect["params"];

// The LoRaWAN devices table reads these from the link
const lorawanDevicesParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
  connection: "string?",
} satisfies Redirect["params"];

// The scenes table reads these from the link
const scenesTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
  floor: "string?",
  area: "string?",
  device: "string?",
  entity: "string?",
  label: "string?",
  category: "string?",
  assistants: "string?",
} satisfies Redirect["params"];

// The scripts table reads these from the link
const scriptsTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
  floor: "string?",
  area: "string?",
  device: "string?",
  entity: "string?",
  label: "string?",
  category: "string?",
  assistants: "string?",
  blueprint: "string?",
} satisfies Redirect["params"];

// The blueprints table reads these from the link
const blueprintsTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
} satisfies Redirect["params"];

// The tags table reads these from the link
const tagsTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
} satisfies Redirect["params"];

// The statistics table reads these from the link
const statisticsTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
} satisfies Redirect["params"];

// The States tool reads these from the link
const toolsStateParams = {
  search: "string?",
  floor: "string?",
  area: "string?",
  area_match: "string?",
  device: "string?",
  device_match: "string?",
  entity: "string?",
  entity_match: "string?",
  device_class: "string?",
  device_class_match: "string?",
  domain: "string?",
  domain_match: "string?",
  entity_domain: "string?",
  entity_domain_match: "string?",
  label: "string?",
  label_match: "string?",
  state: "string?",
  state_match: "string?",
  attribute: "string?",
  open: "string?",
  view: "string?",
  sort: "string?",
  direction: "string?",
  sidebar: "string?",
  filters: "string?",
  no_area: "string?",
  no_device: "string?",
  no_device_class: "string?",
  no_label: "string?",
} satisfies Redirect["params"];

// The application credentials table reads these from the link
const applicationCredentialsTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
} satisfies Redirect["params"];

// The devices table reads these from the link
const devicesTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
  status: "string?",
  floor: "string?",
  area: "string?",
  domain: "string?",
  label: "string?",
  config_entry: "string?",
  sub_entry: "string?",
} satisfies Redirect["params"];

// The entities table reads these from the link
const entitiesTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
  status: "string?",
  floor: "string?",
  area: "string?",
  device: "string?",
  device_class: "string?",
  domain: "string?",
  entity_domain: "string?",
  label: "string?",
  assistants: "string?",
  config_entry: "string?",
  sub_entry: "string?",
} satisfies Redirect["params"];

// The automations table reads these from the link
const automationsTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
  floor: "string?",
  area: "string?",
  device: "string?",
  entity: "string?",
  label: "string?",
  category: "string?",
  assistants: "string?",
  blueprint: "string?",
} satisfies Redirect["params"];

export const getMyRedirects = (): Redirects => ({
  application_credentials: {
    redirect: "/config/application_credentials",
    params: applicationCredentialsTableParams,
  },
  tools_assist: {
    redirect: "/config/tools/assist",
  },
  tools_debug: {
    redirect: "/config/tools/debug",
  },
  tools_states: {
    redirect: "/config/tools/state",
    params: toolsStateParams,
  },
  tools_action_history: {
    component: "logbook",
    redirect: "/config/tools/action-history",
  },
  tools_actions: {
    redirect: "/config/tools/action",
  },
  tools_perform_action: {
    redirect: "/config/tools/action",
    params: {
      service: "string",
    },
  },
  tools_template: {
    redirect: "/config/tools/template",
  },
  tools_events: {
    redirect: "/config/tools/event",
  },
  tools_statistics: {
    redirect: "/config/tools/statistics",
    params: statisticsTableParams,
  },
  tools_yaml: {
    redirect: "/config/tools/yaml",
  },
  developer_assist: {
    redirect: "/config/tools/assist",
  },
  developer_debug: {
    redirect: "/config/tools/debug",
  },
  developer_states: {
    redirect: "/config/tools/state",
    params: toolsStateParams,
  },
  developer_services: {
    redirect: "/config/tools/action",
  },
  developer_call_service: {
    redirect: "/config/tools/action",
    params: {
      service: "string",
    },
  },
  developer_template: {
    redirect: "/config/tools/template",
  },
  developer_events: {
    redirect: "/config/tools/event",
  },
  developer_statistics: {
    redirect: "/config/tools/statistics",
  },
  server_controls: {
    redirect: "/config/tools/yaml",
  },
  calendar: {
    component: "calendar",
    redirect: "/calendar",
    params: {
      add_event: "string?",
      entity_id: "string?",
      summary: "string?",
      start: "string?",
      end: "string?",
      description: "string?",
      location: "string?",
      rrule: "string?",
    },
  },
  todo: {
    component: "todo",
    redirect: "/todo",
    params: {
      add_item: "string?",
      entity_id: "string?",
      summary: "string?",
      description: "string?",
      due: "string?",
    },
  },
  companion_app: {
    redirect: "#external-app-configuration",
  },
  config: {
    redirect: "/config/dashboard",
  },
  link: {
    component: "cloud",
    redirect: "/config/cloud",
  },
  cloud: {
    // Old key of link, still used by existing links and my.home-assistant.io
    component: "cloud",
    redirect: "/config/cloud",
  },
  config_flow_start: {
    redirect: "/config/integrations/dashboard/add",
    params: {
      domain: "string",
    },
  },
  brand: {
    redirect: "/config/integrations/dashboard/add",
    params: {
      brand: "string",
    },
  },
  integration: {
    redirect: "/config/integrations/integration",
    params: {
      domain: "string",
      search: "string?",
    },
  },
  integrations: {
    redirect: "/config/integrations/dashboard",
    params: {
      search: "string?",
      status: "string?",
    },
  },
  config_mqtt: {
    component: "mqtt",
    redirect: "/config/mqtt",
  },
  config_zha: {
    component: "zha",
    redirect: "/config/zha/dashboard",
  },
  config_zwave_js: {
    component: "zwave_js",
    redirect: "/config/zwave_js/dashboard",
  },
  config_matter: {
    component: "matter",
    redirect: "/config/matter/dashboard",
  },
  config_thread: {
    component: "thread",
    redirect: "/config/thread",
  },
  config_lorawan: {
    component: "lorawan",
    redirect: "/config/lorawan/overview",
  },
  lorawan_devices: {
    component: "lorawan",
    redirect: "/config/lorawan/devices",
    params: lorawanDevicesParams,
  },
  add_zigbee_device: {
    component: "zha",
    redirect: "/config/zha/add",
  },
  add_zwave_device: {
    component: "zwave_js",
    redirect: "/config/zwave_js/add",
  },
  add_matter_device: {
    component: "matter",
    redirect: "/config/matter/add",
  },
  bluetooth_advertisement_monitor: {
    component: "bluetooth",
    redirect: "/config/bluetooth/advertisement-monitor",
    params: bluetoothTableParams,
  },
  bluetooth_connection_monitor: {
    component: "bluetooth",
    redirect: "/config/bluetooth/connection-monitor",
    params: bluetoothTableParams,
  },
  bluetooth_visualization: {
    component: "bluetooth",
    redirect: "/config/bluetooth/visualization",
  },
  config_ai: {
    redirect: "/config/ai",
  },
  config_ai_task: {
    redirect: "/config/ai",
  },
  config_bluetooth: {
    component: "bluetooth",
    redirect: "/config/bluetooth",
  },
  config_connectivity: {
    redirect: "/config/connectivity",
  },
  config_dhcp: {
    component: "dhcp",
    redirect: "/config/dhcp",
    params: discoveryTableParams,
  },
  config_energy: {
    component: "energy",
    redirect: "/config/energy",
  },
  config_infrared: {
    redirect: "/config/infrared",
  },
  config_modbus: {
    component: "modbus",
    redirect: "/config/modbus",
  },
  config_radiofrequency: {
    component: "radio_frequency",
    redirect: "/config/radio-frequency",
  },
  config_serial: {
    component: "usb",
    redirect: "/config/serial",
  },
  config_ssdp: {
    component: "ssdp",
    redirect: "/config/ssdp",
    params: discoveryTableParams,
  },
  config_zeroconf: {
    component: "zeroconf",
    redirect: "/config/zeroconf",
    params: discoveryTableParams,
  },
  devices: {
    redirect: "/config/devices/dashboard",
    params: devicesTableParams,
  },
  entities: {
    redirect: "/config/entities",
    params: entitiesTableParams,
  },
  labels: {
    redirect: "/config/labels",
    params: labelsTableParams,
  },
  energy: {
    component: "energy",
    redirect: "/energy",
  },
  areas: {
    redirect: "/config/areas/dashboard",
  },
  blueprint_import: {
    component: "blueprint",
    redirect: "/config/blueprint/dashboard/import",
    params: {
      blueprint_url: "url",
    },
  },
  blueprints: {
    component: "blueprint",
    redirect: "/config/blueprint/dashboard",
    params: blueprintsTableParams,
  },
  automations: {
    component: "automation",
    redirect: "/config/automation/dashboard",
    params: automationsTableParams,
  },
  scenes: {
    component: "scene",
    redirect: "/config/scene/dashboard",
    params: scenesTableParams,
  },
  scripts: {
    component: "script",
    redirect: "/config/script/dashboard",
    params: scriptsTableParams,
  },
  helpers: {
    redirect: "/config/helpers",
    params: helpersTableParams,
  },
  labs: {
    redirect: "/config/labs",
    params: {
      domain: "string?",
      preview_feature: "string?",
    },
  },
  tags: {
    component: "tag",
    redirect: "/config/tags",
    params: tagsTableParams,
  },
  voice_assistants: {
    redirect: "/config/voice-assistants",
  },
  lovelace_dashboards: {
    component: "lovelace",
    redirect: "/config/lovelace/dashboards",
    params: dashboardsTableParams,
  },
  lovelace_resources: {
    component: "lovelace",
    redirect: "/config/lovelace/resources",
    params: dashboardResourcesTableParams,
  },
  oauth: {
    redirect: "/auth/external/callback",
    navigate_outside_spa: true,
    params: {
      error: "string?",
      code: "string?",
      state: "string",
    },
  },
  people: {
    component: "person",
    redirect: "/config/person",
  },
  zones: {
    component: "zone",
    redirect: "/config/zone",
  },
  users: {
    redirect: "/config/users",
    params: usersTableParams,
  },
  general: {
    redirect: "/config/general",
  },
  logs: {
    redirect: "/config/logs",
    params: {
      provider: "string?",
      search: "string?",
      integration: "string?",
      level: "string?",
      raw: "string?",
    },
  },
  repairs: {
    component: "repairs",
    redirect: "/config/repairs",
  },
  info: {
    redirect: "/config/info",
  },
  system_health: {
    redirect: "/config/repairs?dialog=system-health",
  },
  hardware: {
    redirect: "/config/hardware",
  },
  storage: {
    redirect: "/config/storage",
  },
  network: {
    redirect: "/config/network",
  },
  analytics: {
    redirect: "/config/analytics",
  },
  updates: {
    redirect: "/config/updates",
  },
  system_dashboard: {
    redirect: "/config/system",
  },
  customize: {
    // customize was removed in 2021.12, fallback to dashboard
    redirect: "/config/dashboard",
  },
  profile_security: {
    redirect: "/profile/security",
  },
  profile_preferences: {
    redirect: "/profile/preferences",
  },
  profile_localization: {
    redirect: "/profile/localization",
  },
  profile_browser: {
    redirect: "/profile/browser",
  },
  profile: {
    redirect: "/profile",
  },
  logbook: {
    component: "logbook",
    redirect: "/logbook",
  },
  history: {
    component: "history",
    redirect: "/history",
  },
  maintenance: {
    redirect: "/maintenance",
  },
  overview: {
    redirect: "/home/overview",
  },
  climate: {
    redirect: "/climate",
  },
  lights: {
    redirect: "/light",
  },
  security: {
    redirect: "/security",
  },
  media_browser: {
    component: "media_source",
    redirect: "/media-browser",
  },
  backup_list: {
    component: "backup",
    redirect: "/config/backup/backups",
    params: backupsTableParams,
  },
  backup_config: {
    component: "backup",
    redirect: "/config/backup/settings",
  },
  backup: {
    component: "backup",
    redirect: "/config/backup",
  },
  supervisor_snapshots: {
    component: "backup",
    redirect: "/config/backup",
  },
  supervisor_backups: {
    component: "backup",
    redirect: "/config/backup",
  },
  supervisor_system: {
    // Moved from Supervisor panel in 2022.5
    redirect: "/config/system",
  },
  supervisor_logs: {
    // Moved from Supervisor panel in 2022.5
    redirect: "/config/logs?provider=supervisor",
  },
  supervisor_info: {
    // Moved from Supervisor panel in 2022.5
    redirect: "/config/info",
  },
  supervisor_store: {
    component: "hassio",
    redirect: "/config/apps/available",
  },
  supervisor_apps: {
    component: "hassio",
    redirect: "/config/apps",
  },
  supervisor_addons: {
    component: "hassio",
    redirect: "/config/apps",
  },
  supervisor: {
    // Supervisor panel was removed in 2026.2, fallback to apps
    component: "hassio",
    redirect: "/config/apps",
  },
  supervisor_app: {
    component: "hassio",
    redirect: "/config/app",
    params: {
      app: "string",
    },
    optional_params: {
      repository_url: "url",
    },
  },
  supervisor_addon: {
    component: "hassio",
    redirect: "/config/app",
    params: {
      addon: "string",
    },
    optional_params: {
      repository_url: "url",
    },
  },
  supervisor_add_addon_repository: {
    component: "hassio",
    redirect: "/config/apps/available",
    params: {
      repository_url: "url",
    },
  },
  hacs_repository: {
    component: "marketplace",
    redirect: "/marketplace/_my_redirect/hacs_repository",
    params: {
      owner: "string",
      repository: "string",
      category: "string?",
    },
  },
  marketplace_repository: {
    component: "marketplace",
    redirect: "/marketplace/_my_redirect/marketplace_repository",
    params: {
      owner: "string",
      repository: "string",
      category: "string?",
    },
  },
  marketplace_discover: {
    component: "marketplace",
    redirect: "/marketplace/discover",
  },
  marketplace_browse: {
    component: "marketplace",
    redirect: "/marketplace/browse",
    params: marketplaceTableParams,
  },
  marketplace_installed: {
    component: "marketplace",
    redirect: "/marketplace/installed",
    params: marketplaceTableParams,
  },
  marketplace_repositories: {
    component: "marketplace",
    redirect: "/marketplace/repositories",
  },
});

const getRedirect = (path: string): Redirect | undefined =>
  getMyRedirects()?.[path];

// The backups table reads these from the link
const backupsTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
  type: "string?",
  location: "string?",
} satisfies Redirect["params"];

export type ParamType = "url" | "string" | "string?";

export type Redirects = Record<string, Redirect>;
export interface Redirect {
  redirect: string;
  // Set to True to use browser redirect instead of frontend navigation
  navigate_outside_spa?: boolean;
  component?: string;
  params?: Record<string, ParamType>;
  optional_params?: Record<string, ParamType>;
}

// The dashboards table reads these from the link
const dashboardsTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
  group: "string?",
} satisfies Redirect["params"];

// The dashboard resources table reads these from the link
const dashboardResourcesTableParams = {
  search: "string?",
  sort: "string?",
  direction: "string?",
} satisfies Redirect["params"];

@customElement("ha-panel-my")
class HaPanelMy extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() public _error?: string;

  private _redirect?: Redirect;

  connectedCallback() {
    super.connectedCallback();
    const path = this.route.path.substring(
      1,
      this.route.path.endsWith("/") ? this.route.path.length - 1 : undefined
    );

    this._redirect = getRedirect(path);

    if (!this._redirect) {
      this._error = "not_supported";
      return;
    }

    if (this._redirect.redirect === "#external-app-configuration") {
      if (this._hassConfig.auth.external?.config.hasSettingsScreen) {
        this._hassConfig.auth.external!.fireMessage({
          type: "config_screen/show",
        });
        return;
      }
      this._error = "not_app";
      return;
    }

    if (
      this._redirect.component &&
      !isComponentLoaded(this._hassConfig.config, this._redirect.component)
    ) {
      this._i18n.loadBackendTranslation("title", this._redirect.component);
      this._error =
        this._redirect.component === "hassio"
          ? "no_supervisor"
          : "no_component";
      const component = this._redirect.component;
      if ((PROTOCOL_INTEGRATIONS as readonly string[]).includes(component)) {
        const params = extractSearchParamsObject();
        this._i18n
          .loadFragmentTranslation("config")
          .then()
          .then(() => {
            protocolIntegrationPicked(
              this,
              this._api.callWS,
              this._i18n.localize,
              this._i18n.loadBackendTranslation,
              this._hassConfig.config,
              component,
              {
                domain: params.domain,
                brand: params.brand,
              }
            );
          });
      }
      return;
    }

    let url: string;
    try {
      url = this._createRedirectUrl();
    } catch (_err: any) {
      this._error = "url_error";
      return;
    }

    if (this._redirect.navigate_outside_spa) {
      location.assign(url);
    } else {
      navigate(url, { replace: true });
    }
  }

  protected render() {
    if (this._error) {
      let error: string;
      switch (this._error) {
        case "not_supported":
          error =
            this._i18n.localize("ui.panel.my.not_supported", {
              link: html`<a
                target="_blank"
                rel="noreferrer noopener"
                href="https://my.home-assistant.io/faq.html#supported-pages"
                >${this._i18n.localize("ui.panel.my.faq_link")}</a
              >`,
            }) || "This redirect is not supported.";
          break;
        case "no_component":
          error =
            this._i18n.localize("ui.panel.my.component_not_loaded", {
              integration: html`<a
                target="_blank"
                rel="noreferrer noopener"
                href=${documentationUrl(
                  this._hassConfig,
                  `/integrations/${this._redirect!.component!}`
                )}
                >${domainToName(
                  this._i18n.localize,
                  this._redirect!.component!
                )}</a
              >`,
            }) || "This redirect is not supported.";
          break;
        case "no_supervisor":
          error = this._i18n.localize("ui.panel.my.no_supervisor", {
            docs_link: html`<a
              target="_blank"
              rel="noreferrer noopener"
              href=${documentationUrl(this._hassConfig, "/installation")}
              >${this._i18n.localize("ui.panel.my.documentation")}</a
            >`,
          });
          break;
        case "not_app":
          error = this._i18n.localize("ui.panel.my.not_app", {
            link: html`<a
              target="_blank"
              rel="noreferrer noopener"
              href="https://companion.home-assistant.io/download"
              >${this._i18n.localize("ui.panel.my.download_app")}</a
            >`,
          });
          break;
        case "url_error":
          error = this._i18n.localize("ui.panel.my.url_error");
          break;
        default:
          error = this._i18n.localize("ui.panel.my.error") || "Unknown error";
      }
      return html`<hass-error-screen .error=${error}></hass-error-screen>`;
    }
    return nothing;
  }

  private _createRedirectUrl(): string {
    const params = extractSearchParamsObject();

    // The Marketplace took over HACS, links to its integration page still say hacs
    if (
      this._redirect!.redirect === "/config/integrations/integration" &&
      params.domain === "hacs"
    ) {
      const marketplaceParams = new URLSearchParams(
        this._createRedirectParams()
      );

      marketplaceParams.set("domain", "marketplace");

      return `${this._redirect!.redirect}?${marketplaceParams}`;
    }

    // Special case for supervisor_app/supervisor_addon: use path-based URL
    // Support both "app" (new) and "addon" (legacy) parameters
    if (this._redirect!.redirect === "/config/app") {
      const appSlug = params.app || params.addon;
      if (appSlug) {
        delete params.app;
        delete params.addon;
        const optionalParams = this._createOptionalParams(params);
        return `/config/app/${appSlug}/info${optionalParams}`;
      }
    }

    const resultParams = this._createRedirectParams();
    return `${this._redirect!.redirect}${resultParams}`;
  }

  private _createRedirectParams(): string {
    const params = extractSearchParamsObject();
    if (
      !this._redirect!.params &&
      !this._redirect!.optional_params &&
      !Object.keys(params).length
    ) {
      return "";
    }
    const resultParams = {};
    for (const [key, type] of Object.entries(this._redirect!.params || {})) {
      const value = params[key];
      if (!value && type.endsWith("?")) {
        continue;
      }
      if (!value || !this._checkParamType(type, value)) {
        throw Error();
      }
      resultParams[key] = value;
    }
    for (const [key, type] of Object.entries(
      this._redirect!.optional_params || {}
    )) {
      const value = params[key];
      if (value) {
        if (!this._checkParamType(type, value)) {
          throw Error();
        }
        resultParams[key] = value;
      }
    }
    return Object.keys(resultParams).length
      ? `?${createSearchParam(resultParams)}`
      : "";
  }

  private _createOptionalParams(params: Record<string, string>): string {
    if (!this._redirect!.optional_params) {
      return "";
    }
    const resultParams = {};
    for (const [key, type] of Object.entries(this._redirect!.optional_params)) {
      const value = params[key];
      if (value) {
        if (!this._checkParamType(type, value)) {
          throw Error();
        }
        resultParams[key] = value;
      }
    }
    return Object.keys(resultParams).length
      ? `?${createSearchParam(resultParams)}`
      : "";
  }

  private _checkParamType(type: ParamType, value: string) {
    if (type === "string" || type === "string?") {
      return true;
    }
    if (type === "url") {
      return value && value === sanitizeUrl(value);
    }
    return false;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-my": HaPanelMy;
  }
}
