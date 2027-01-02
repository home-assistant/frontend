import {
  mdiBug,
  mdiBugPlay,
  mdiBugStop,
  mdiDotsVertical,
  mdiDownload,
  mdiFileCodeOutline,
  mdiHelpCircleOutline,
  mdiOpenInNew,
  mdiPackageVariant,
  mdiPlus,
  mdiTextBoxOutline,
  mdiWeb,
  mdiStore,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, queryAll, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { ensureArray } from "../../../common/array/ensure-array";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { QueryParamsController } from "../../../common/controllers/query-params-controller";
import { consume } from "../../../common/decorators/consume";
import type { HASSDomTargetEvent } from "../../../common/dom/fire_event";
import { computeDeviceNameDisplay } from "../../../common/entity/compute_device_name";
import {
  PROTOCOL_INTEGRATIONS,
  protocolIntegrationPicked,
} from "../../../common/integrations/protocolIntegrationPicked";
import {
  caseInsensitiveStringCompare,
  stringCompare,
} from "../../../common/string/compare";
import type { LocalizeFunc } from "../../../common/translations/localize";
import {
  integrationQueryParamConfig,
  integrationSearchFromUrl,
} from "../../../common/url/integrations-query-params";
import { nextRender } from "../../../common/util/render-status";
import "../../../components/ha-button";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../components/input/ha-input-search";
import "../../../components/ha-icon-next";
import "../../../components/item/ha-list-item-base";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import { getSignedPath } from "../../../data/auth";
import type { ConfigEntry, SubEntry } from "../../../data/config_entries";
import {
  ERROR_STATES,
  getConfigEntries,
  getSubEntries,
} from "../../../data/config_entries";
import { ATTENTION_SOURCES } from "../../../data/config_flow";
import { ConnectionSubscriptionController } from "../../../data/connection-subscription-controller";
import type { DeviceRegistryEntry } from "../../../data/device/device_registry";
import type { DiagnosticInfo } from "../../../data/diagnostics";
import { fetchDiagnosticHandler } from "../../../data/diagnostics";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import { subscribeEntityRegistry } from "../../../data/entity/entity_registry";
import { fetchEntitySourcesWithCache } from "../../../data/entity/entity_sources";
import {
  getCoreLogFileDownloadUnavailableReason,
  getErrorLogDownloadUrl,
} from "../../../data/error_log";
import {
  apiContext,
  areasContext,
  brandsAccessTokenContext,
  configContext,
  devicesContext,
  internationalizationContext,
  manifestsContext,
  statesContext,
  uiContext,
} from "../../../data/context";
import type {
  DomainManifestLookup,
  IntegrationLogInfo,
  IntegrationManifest,
} from "../../../data/integration";
import {
  LogSeverity,
  domainToName,
  fetchIntegrationManifest,
  getConfigPanelPath,
  integrationIssuesUrl,
  setIntegrationLogLevel,
  subscribeLogInfo,
} from "../../../data/integration";
import { QUALITY_SCALE_MAP } from "../../../data/integration_quality_scale";
import { showConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-config-flow";
import { showSubConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-sub-config-flow";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import { showLiveLogDialog } from "./show-dialog-live-log";
import "../../../layouts/hass-subpage";
import { multiTermSearch } from "../../../resources/fuseMultiTerm";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistant, Panels } from "../../../types";
import { brandsUrl } from "../../../util/brands-url";
import { documentationUrl } from "../../../util/documentation-url";
import { fileDownload } from "../../../util/file_download";
import { configSections } from "../config-sections";
import "./ha-config-entry-row";
import type { HaConfigEntryRow } from "./ha-config-entry-row";
import type { DataEntryFlowProgressExtended } from "./ha-config-integrations";
import { showAddIntegrationDialog } from "./show-add-integration-dialog";
import { showPickConfigEntryDialog } from "./show-pick-config-entry-dialog";

export interface SubEntryData {
  subEntry: SubEntry;
  devices: DeviceRegistryEntry[];
  services: DeviceRegistryEntry[];
}

export interface ConfigEntryData {
  entry: ConfigEntry;
  devices: DeviceRegistryEntry[];
  services: DeviceRegistryEntry[];
  subEntries: SubEntryData[];
}

// The AI settings show how to connect to the MCP server and its APIs.
const AI_SETTINGS_DOMAINS = ["mcp", "mcp_server"];

interface UiParts {
  panels: Panels;
  darkMode?: boolean;
}

const pickUiParts = memoizeOne(
  (panels: Panels, darkMode?: boolean): UiParts => ({ panels, darkMode })
);

@customElement("ha-config-integration-page")
class HaConfigIntegrationPage extends LitElement {
  @property() public domain!: string;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public configEntries?: ConfigEntry[];

  @property({ attribute: false })
  public configEntriesInProgress: DataEntryFlowProgressExtended[] = [];

  @state() private _entities: EntityRegistryEntry[] = [];

  @state() private _manifest?: IntegrationManifest;

  /** The manifests of all loaded integrations, to find the dependents. */
  @consume({ context: manifestsContext, subscribe: true })
  @state()
  private _loadedManifests?: DomainManifestLookup;

  @state() private _extraConfigEntries?: ConfigEntry[];

  @state() private _diagnosticHandler?: DiagnosticInfo;

  @state() private _logInfo?: IntegrationLogInfo;

  @state() private _logInfoLoaded = false;

  @state() private _debugLogReady = false;

  private _debugLogRequest = 0;

  @state() private _searchParms = new URLSearchParams(
    __DEMO__ ? window.location.search : window.location.hash.substring(1)
  );

  @state() private _filter = "";

  @state() private _subEntries: Record<string, SubEntry[]> = {};

  private _subEntriesFetchId = 0;

  @state() private _domainEntities: Record<string, string[]> = {};

  @queryAll("ha-config-entry-row")
  private _configEntryRows!: NodeListOf<HaConfigEntryRow>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ panels, themes }) => pickUiParts(panels, themes?.darkMode),
  })
  private _ui!: UiParts;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  private _queryParams = new QueryParamsController(
    this,
    integrationQueryParamConfig,
    {
      enabled: () => true,
      navigated: () => this._applyUrl(),
    }
  );

  private _handleHashChange = () => {
    this._searchParms = new URLSearchParams(
      __DEMO__ ? window.location.search : window.location.hash.substring(1)
    );
  };

  private _domainConfigEntries = memoizeOne(
    (domain: string, configEntries?: ConfigEntry[]): ConfigEntry[] =>
      configEntries
        ? configEntries.filter((entry) => entry.domain === domain)
        : []
  );

  private _domainConfigEntriesInProgress = memoizeOne(
    (
      domain: string,
      configEntries?: DataEntryFlowProgressExtended[]
    ): DataEntryFlowProgressExtended[] =>
      configEntries
        ? configEntries.filter((entry) => entry.handler === domain)
        : []
  );

  public connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("hashchange", this._handleHashChange);
    this._handleHashChange();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("hashchange", this._handleHashChange);
    this._resetDebugLogReady();
  }

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeEntityRegistry(connection, (entities) => {
          this._entities = entities;
        }),
    });
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeLogInfo(connection, (log_infos) => {
          // Core leaves out integrations that are not loaded and have no custom level
          const logInfo = log_infos.find(
            (log_info) => log_info.domain === this.domain
          );
          if (
            logInfo?.level === LogSeverity.DEBUG &&
            this._logInfo?.level !== LogSeverity.DEBUG
          ) {
            this._resetDebugLogReady();
          }
          this._logInfo = logInfo;
          this._logInfoLoaded = true;
        }),
    });
  }

  protected willUpdate(changedProperties: PropertyValues): void {
    if (changedProperties.has("domain")) {
      this._i18n.loadBackendTranslation("title", [this.domain]);
      this._i18n.loadBackendTranslation("config", [this.domain]);
      this._i18n.loadBackendTranslation("config_subentries", [this.domain]);
      this._extraConfigEntries = undefined;
      this._manifest = undefined;
      this._resetDebugLogReady();
      this._filter = "";
      this._subEntries = {};
      this._fetchManifest();
      this._fetchDiagnostics();
      this._fetchEntitySources();
    }

    if (!this.hasUpdated) {
      this._applyUrl();
    }
    if (
      changedProperties.has("configEntries") ||
      changedProperties.has("_extraConfigEntries")
    ) {
      const entries = this._domainConfigEntries(
        this.domain,
        this._extraConfigEntries || this.configEntries
      );
      this._fetchAllSubEntries(entries);
    }
  }

  private async _fetchEntitySources() {
    const entitySources = await fetchEntitySourcesWithCache(
      this._api.callWS,
      this._states ?? {}
    );

    const entitiesByDomain = {};

    for (const [entity, source] of Object.entries(entitySources)) {
      if (!(source.domain in entitiesByDomain)) {
        entitiesByDomain[source.domain] = [];
      }
      entitiesByDomain[source.domain].push(entity);
    }

    this._domainEntities = entitiesByDomain;
  }

  private get _isMarketplace(): boolean {
    return (
      this._manifest?.installation_type === "marketplace" &&
      !this._manifest.overwrites_built_in
    );
  }

  protected updated(changed: PropertyValues) {
    super.updated(changed);
    if (
      this._searchParms.has("config_entry") &&
      ((changed.has("configEntries") && !changed.get("configEntries")) ||
        changed.has("_searchParms")) &&
      this.configEntries
    ) {
      this._highlightEntry();
    }
  }

  protected render() {
    if (!this.configEntries || !this.domain) {
      return nothing;
    }

    const configEntries = this._domainConfigEntries(
      this.domain,
      this._extraConfigEntries || this.configEntries
    );

    const supportedSubentryTypes = new Set<string>();

    configEntries.forEach((entry) => {
      Object.keys(entry.supported_subentry_types).forEach((type) => {
        supportedSubentryTypes.add(type);
      });
    });

    const configEntriesInProgress = this._domainConfigEntriesInProgress(
      this.domain,
      this.configEntriesInProgress
    );

    const discoveryFlows = this._discoveryFlows(
      configEntriesInProgress,
      this._i18n.locale.language
    );

    const attentionFlows = this._attentionFlows(configEntriesInProgress);

    const attentionEntries = this._attentionEntries(configEntries);

    const normalEntries = this._normalEntries(
      configEntries,
      this._i18n.locale.language
    );

    const normalData = this._buildNormalEntryData(
      normalEntries,
      this._devices,
      this._subEntries,
      this._i18n.locale.language,
      this._i18n.localize
    );
    const attentionData = this._buildAttentionEntryData(
      attentionEntries,
      this._devices,
      this._subEntries,
      this._i18n.locale.language,
      this._i18n.localize
    );
    const filteredNormalData = this._filterNormalTree(
      normalData,
      this._filter,
      this._areas
    );
    const filteredDiscoveryData = this._filterDiscoveryTree(
      discoveryFlows,
      this._filter
    );
    const filteredAttentionFlows = this._filterAttentionFlowTree(
      attentionFlows,
      this._filter
    );
    const filteredAttentionData = this._filterAttentionTree(
      attentionData,
      this._filter,
      this._areas
    );
    const devicesRegs = this._getDevices(configEntries, this._devices);
    const entities = this._getEntities(configEntries, this._entities);
    let numberOfEntities = entities.length;

    if (
      this.domain in this._domainEntities &&
      numberOfEntities !== this._domainEntities[this.domain].length
    ) {
      if (!numberOfEntities) {
        numberOfEntities = this._domainEntities[this.domain].length;
      } else {
        const entityIds = new Set(entities.map((entity) => entity.entity_id));
        for (const entityId of this._domainEntities[this.domain]) {
          entityIds.add(entityId);
        }
        numberOfEntities = entityIds.size;
      }
    }

    const services = devicesRegs.filter(
      (device) => device.entry_type === "service"
    );
    const devices = devicesRegs.filter(
      (device) => device.entry_type !== "service"
    );

    const canAddDevice = (PROTOCOL_INTEGRATIONS as readonly string[]).includes(
      this.domain
    );

    const dependents = this._getDependents(
      this.domain,
      this._loadedManifests,
      this._i18n.localize,
      this._i18n.locale.language
    );
    // Without the dependents, a dependency looks like a YAML integration.
    const dependencyOnly =
      normalEntries.length === 0 &&
      dependents.length > 0 &&
      !this._manifest?.config_flow;
    // Deleting the last entry in use leaves the dependents without it.
    const entriesInUse = configEntries.filter(
      (entry) => entry.source !== "ignore" && !entry.disabled_by
    );
    const lastEntryId =
      entriesInUse.length === 1 ? entriesInUse[0].entry_id : undefined;
    // Hold back the YAML texts and "Add entry" until the manifest and the
    // dependents are known. Entries do not wait, so a failed request cannot
    // hide them.
    const dependentsLoading =
      normalEntries.length === 0 &&
      (!this._manifest ||
        (!this._manifest.config_flow && !this._loadedManifests));

    const configPanel = isComponentLoaded(this._hassConfig.config, this.domain)
      ? getConfigPanelPath(this.domain, this._ui.panels)
      : undefined;
    // Without a config flow, the panel is where the integration is set up.
    const setUpInPanel = Boolean(
      configPanel && this._manifest && !this._manifest.config_flow
    );

    const showAddEntry =
      this._manifest?.integration_type !== "hardware" &&
      !dependencyOnly &&
      !dependentsLoading &&
      !setUpInPanel &&
      (!this._manifest?.single_config_entry ||
        (normalData.length === 0 && attentionData.length === 0));

    const documentationLink = this._manifest?.is_built_in
      ? documentationUrl(
          this._hassConfig,
          `/integrations/${this._manifest.domain}`
        )
      : this._manifest?.documentation;

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/config/integrations/dashboard"
      >
        ${
          documentationLink
            ? html`
                <a
                  slot="toolbar-icon"
                  href=${documentationLink}
                  rel="noreferrer"
                  target="_blank"
                >
                  <ha-icon-button
                    .label=${this._i18n.localize(
                      "ui.panel.config.integrations.config_entry.documentation"
                    )}
                    .path=${mdiHelpCircleOutline}
                  ></ha-icon-button>
                </a>
              `
            : nothing
        }
        ${
          this._manifest || this._logInfo
            ? html`<ha-dropdown slot="toolbar-icon">
                <ha-icon-button
                  slot="trigger"
                  .label=${this._i18n.localize("ui.common.menu")}
                  .path=${mdiDotsVertical}
                ></ha-icon-button>
                ${
                  this._manifest &&
                  (this._manifest.is_built_in || this._manifest.issue_tracker)
                    ? html`
                        <a
                          href=${integrationIssuesUrl(this.domain, this._manifest)}
                          rel="noreferrer"
                          target="_blank"
                        >
                          <ha-dropdown-item>
                            <ha-svg-icon
                              slot="icon"
                              .path=${mdiBug}
                            ></ha-svg-icon>
                            ${this._i18n.localize(
                              "ui.panel.config.integrations.config_entry.known_issues"
                            )}
                            <ha-svg-icon
                              slot="details"
                              .path=${mdiOpenInNew}
                            ></ha-svg-icon>
                          </ha-dropdown-item>
                        </a>
                      `
                    : nothing
                }
                ${
                  // Integrations that are not set up are not listed in the log info yet
                  this._logInfoLoaded && (this._logInfo || this._manifest)
                    ? html`<a
                          href=${`/config/logs?search=${encodeURIComponent(this.domain)}`}
                        >
                          <ha-dropdown-item>
                            <ha-svg-icon
                              slot="icon"
                              .path=${mdiTextBoxOutline}
                            ></ha-svg-icon>
                            ${this._i18n.localize("ui.panel.config.logs.caption")}
                            <ha-icon-next slot="details"></ha-icon-next>
                          </ha-dropdown-item>
                        </a>
                        <ha-dropdown-item
                          .variant=${
                            this._logInfo?.level === LogSeverity.DEBUG
                              ? "danger"
                              : "default"
                          }
                          @click=${
                            this._logInfo?.level === LogSeverity.DEBUG
                              ? this._handleDisableDebugLogging
                              : this._handleEnableDebugLogging
                          }
                        >
                          <ha-svg-icon
                            slot="icon"
                            .path=${
                              this._logInfo?.level === LogSeverity.DEBUG
                                ? mdiBugStop
                                : mdiBugPlay
                            }
                          ></ha-svg-icon>
                          ${
                            this._logInfo?.level === LogSeverity.DEBUG
                              ? this._i18n.localize(
                                  "ui.panel.config.integrations.config_entry.disable_debug_logging"
                                )
                              : this._i18n.localize(
                                  "ui.panel.config.integrations.config_entry.enable_debug_logging"
                                )
                          }
                        </ha-dropdown-item>`
                    : nothing
                }
              </ha-dropdown>`
            : nothing
        }

        <div class="container">
          <div class="header">
            <div class="title-container">
              <div class="logo-container">
                <img
                  alt=${domainToName(this._i18n.localize, this.domain)}
                  src=${brandsUrl(
                    {
                      domain: this.domain,
                      type: "icon@2x",
                      darkOptimized: this._ui.darkMode,
                    },
                    this._hassConfig.auth.data.hassUrl
                  )}
                  crossorigin="anonymous"
                  referrerpolicy="no-referrer"
                  @load=${this._onImageLoad}
                  @error=${this._onImageError}
                />
              </div>
              <div class="title">
                <h1>${domainToName(this._i18n.localize, this.domain)}</h1>
                <div class="sub">
                  ${
                    this._manifest?.version != null
                      ? html`<span class="version"
                          >${this._i18n.localize(
                            "ui.panel.config.integrations.config_entry.version",
                            { version: this._manifest.version }
                          )}</span
                        >`
                      : nothing
                  }
                  ${
                    this._manifest?.is_built_in === false
                      ? html`<div
                          class=${`integration-info ${
                            this._manifest.overwrites_built_in
                              ? "error"
                              : this._isMarketplace
                                ? "marketplace"
                                : "warn"
                          }`}
                        >
                          <ha-svg-icon
                            .path=${
                              this._isMarketplace ? mdiStore : mdiPackageVariant
                            }
                          ></ha-svg-icon>
                          <a
                            href=${documentationUrl(
                              this._hassConfig,
                              `/docs/quality_scale/#-custom`
                            )}
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            ${this._i18n.localize(
                              this._manifest.overwrites_built_in
                                ? "ui.panel.config.integrations.config_entry.custom_overwrites_core"
                                : this._isMarketplace
                                  ? "ui.panel.config.integrations.config_entry.marketplace_integration"
                                  : "ui.panel.config.integrations.config_entry.custom_integration"
                            )}
                          </a>
                        </div>`
                      : nothing
                  }
                  ${
                    this._manifest?.iot_class?.startsWith("cloud_")
                      ? html`<div class="integration-info">
                          <ha-svg-icon .path=${mdiWeb}></ha-svg-icon>
                          ${this._i18n.localize(
                            "ui.panel.config.integrations.config_entry.depends_on_cloud"
                          )}
                        </div>`
                      : nothing
                  }
                  ${
                    normalEntries.length === 0 &&
                    !dependencyOnly &&
                    !dependentsLoading &&
                    !setUpInPanel &&
                    this._manifest &&
                    !this._manifest.config_flow &&
                    this._hassConfig.config.components.find(
                      (comp) => comp.split(".")[0] === this.domain
                    )
                      ? html`<div class="integration-info info">
                          <ha-svg-icon path=${mdiFileCodeOutline}></ha-svg-icon
                          >${this._i18n.localize(
                            "ui.panel.config.integrations.config_entry.no_config_flow"
                          )}
                        </div>`
                      : nothing
                  }
                  ${
                    this._manifest?.is_built_in &&
                    this._manifest.quality_scale &&
                    this._manifest.quality_scale in QUALITY_SCALE_MAP
                      ? html`
                          <div class="integration-info">
                            <a
                              href=${documentationUrl(
                                this._hassConfig,
                                `/docs/quality_scale/#-${this._manifest.quality_scale}`
                              )}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              <ha-svg-icon
                                class=${`quality-scale ${this._manifest.quality_scale}-quality`}
                                .path=${
                                  QUALITY_SCALE_MAP[
                                    this._manifest.quality_scale
                                  ].icon
                                }
                              ></ha-svg-icon>
                              ${this._i18n.localize(
                                QUALITY_SCALE_MAP[this._manifest.quality_scale]
                                  .translationKey
                              )}
                              <ha-svg-icon
                                class="open-external"
                                .path=${mdiOpenInNew}
                              ></ha-svg-icon>
                            </a>
                          </div>
                        `
                      : nothing
                  }
                </div>
                <div>
                  ${
                    devices.length
                      ? html`
                          <a
                            href=${
                              devices.length === 1
                                ? `/config/devices/device/${devices[0].id}`
                                : `/config/devices/dashboard?historyBack=1&domain=${this.domain}&status=disabled`
                            }
                          >
                            ${this._i18n.localize(
                              `ui.panel.config.integrations.config_entry.devices`,
                              { count: devices.length }
                            )}
                          </a>
                        `
                      : nothing
                  }
                  ${devices.length && services.length ? " • " : ""}
                  ${
                    services.length
                      ? html`<a
                          href=${
                            services.length === 1
                              ? `/config/devices/device/${services[0].id}`
                              : `/config/devices/dashboard?historyBack=1&domain=${this.domain}&status=disabled`
                          }
                        >
                          ${this._i18n.localize(
                            `ui.panel.config.integrations.config_entry.services`,
                            { count: services.length }
                          )}
                        </a>`
                      : nothing
                  }
                  ${
                    (devices.length || services.length) && numberOfEntities
                      ? " • "
                      : ""
                  }
                  ${
                    numberOfEntities
                      ? html`
                          <a
                            href=${`/config/entities?historyBack=1&domain=${this.domain}`}
                          >
                            ${this._i18n.localize(
                              `ui.panel.config.integrations.config_entry.entities`,
                              { count: numberOfEntities }
                            )}
                          </a>
                        `
                      : nothing
                  }
                </div>
              </div>
            </div>
            <div class="actions">
              ${
                configPanel
                  ? html`<ha-button
                      .appearance=${
                        showAddEntry || canAddDevice ? "outlined" : "accent"
                      }
                      href=${`/${configPanel}`}
                    >
                      ${this._i18n.localize(
                        "ui.panel.config.integrations.integration_page.open_config_panel",
                        {
                          name: this._configPanelName(this.domain, configPanel),
                        }
                      )}
                    </ha-button>`
                  : nothing
              }
              ${
                AI_SETTINGS_DOMAINS.includes(this.domain)
                  ? html`<ha-button
                      .appearance=${showAddEntry ? "outlined" : "accent"}
                      href=${
                        // The demo routes with the hash, so it cannot link to a section.
                        __DEMO__ ? "/config/ai" : "/config/ai#mcp"
                      }
                    >
                      ${this._i18n.localize(
                        "ui.panel.config.integrations.integration_page.open_config_panel",
                        {
                          name: this._i18n.localize(
                            "ui.panel.config.ai.caption"
                          ),
                        }
                      )}
                    </ha-button>`
                  : nothing
              }
              ${
                canAddDevice
                  ? html`
                      <ha-button @click=${this._addDevice}>
                        ${this._i18n.localize(
                          "ui.panel.config.integrations.integration_page.add_device"
                        )}
                      </ha-button>
                    `
                  : nothing
              }
              ${
                showAddEntry
                  ? html`<ha-button
                      .appearance=${canAddDevice ? "filled" : "accent"}
                      @click=${this._addIntegration}
                    >
                      ${
                        this._i18n.localize(
                          `component.${this.domain}.config.initiate_flow.user`
                        ) ||
                        (this._manifest?.integration_type
                          ? this._i18n.localize(
                              `ui.panel.config.integrations.integration_page.add_${this._manifest.integration_type}`
                            )
                          : this._i18n.localize(
                              `ui.panel.config.integrations.integration_page.add_entry`
                            ))
                      }
                    </ha-button>`
                  : nothing
              }
              ${Array.from(supportedSubentryTypes).map(
                (flowType) =>
                  html`<ha-button
                    appearance="filled"
                    @click=${this._addSubEntry}
                    .flowType=${flowType}
                    .disabled=${!normalEntries.length}
                  >
                    <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                    ${this._i18n.localize(
                      `component.${this.domain}.config_subentries.${flowType}.initiate_flow.user`
                    )}</ha-button
                  >`
              )}
            </div>
          </div>

          ${
            normalData.length + attentionData.length > 0 || this._filter
              ? html`<ha-input-search
                  appearance="outlined"
                  .value=${this._filter}
                  @input=${this._handleSearchChange}
                  @blur=${this._flushUrl}
                ></ha-input-search>`
              : nothing
          }
          ${
            this._logInfo?.level === LogSeverity.DEBUG
              ? html`<div class="section">
                  <ha-alert
                    alert-type="warning"
                    .narrow=${this.narrow}
                    .title=${this._i18n.localize(
                      "ui.panel.config.integrations.config_entry.debug_logging_enabled"
                    )}
                  >
                    <ha-svg-icon slot="icon" .path=${mdiBugPlay}></ha-svg-icon>
                    ${this._i18n.localize(
                      "ui.panel.config.integrations.config_entry.debug_logging_enabled_description"
                    )}
                    <div slot="action" class="debug-actions">
                      <ha-button
                        size="s"
                        variant="warning"
                        appearance="plain"
                        @click=${this._showLiveLog}
                      >
                        ${this._i18n.localize(
                          "ui.panel.config.integrations.config_entry.show_logs"
                        )}
                      </ha-button>
                      <ha-button
                        size="s"
                        variant="warning"
                        appearance="filled"
                        @click=${this._handleDisableDebugLogging}
                      >
                        ${this._i18n.localize("ui.common.disable")}
                      </ha-button>
                    </div>
                  </ha-alert>
                </div>`
              : this._debugLogReady
                ? html`<div class="section">
                    <ha-alert
                      alert-type="info"
                      dismissable
                      .title=${this._i18n.localize(
                        "ui.panel.config.integrations.config_entry.debug_log_ready"
                      )}
                      @alert-dismissed-clicked=${this._resetDebugLogReady}
                    >
                      ${this._i18n.localize(
                        "ui.panel.config.integrations.config_entry.debug_log_ready_description"
                      )}
                      <br /><br />
                      <ha-button
                        size="s"
                        appearance="filled"
                        @click=${this._downloadDebugLog}
                      >
                        <ha-svg-icon
                          slot="start"
                          .path=${mdiDownload}
                        ></ha-svg-icon>
                        ${this._i18n.localize("ui.common.download")}
                      </ha-button>
                    </ha-alert>
                  </div>`
                : nothing
          }
          ${
            filteredDiscoveryData.length
              ? html`
                  <div class="section">
                    <h3 class="section-header">
                      ${this._i18n.localize(
                        "ui.panel.config.integrations.discovered"
                      )}
                    </h3>
                    <ha-list-base class="discovered">
                      ${filteredDiscoveryData.map(
                        (flow) =>
                          html`<ha-list-item-base class="discovered">
                            <span slot="headline">${flow.localized_title}</span>
                            <ha-button
                              slot="end"
                              variant="success"
                              size="s"
                              .flow=${flow}
                              @click=${this._continueFlow}
                            >
                              ${this._i18n.localize("ui.common.add")}
                            </ha-button>
                          </ha-list-item-base>`
                      )}
                    </ha-list-base>
                  </div>
                `
              : nothing
          }
          ${
            filteredAttentionFlows.length || filteredAttentionData.length
              ? html`
                  <div class="section">
                    <h3 class="section-header">
                      ${this._i18n.localize(
                        `ui.panel.config.integrations.integration_page.attention_entries`
                      )}
                    </h3>
                    ${
                      filteredAttentionFlows.length
                        ? html`<ha-list-base class="attention">
                            ${filteredAttentionFlows.map((flow) => {
                              const attention = ATTENTION_SOURCES.includes(
                                flow.context.source
                              );
                              return html`<ha-list-item-base
                                class="config_entry ${attention ? "attention" : ""}"
                              >
                                <span slot="headline"
                                  >${flow.localized_title}</span
                                >
                                <span slot="supporting-text"
                                  >${this._i18n.localize(
                                    `ui.panel.config.integrations.${
                                      attention ? "attention" : "discovered"
                                    }`
                                  )}</span
                                >
                                <ha-button
                                  slot="end"
                                  .flow=${flow}
                                  @click=${this._continueFlow}
                                  variant="warning"
                                  >${this._i18n.localize(
                                    `ui.panel.config.integrations.${
                                      attention ? "reconfigure" : "configure"
                                    }`
                                  )}</ha-button
                                >
                              </ha-list-item-base>`;
                            })}
                          </ha-list-base>`
                        : nothing
                    }
                    ${filteredAttentionData.map(
                      (data) =>
                        html`<ha-config-entry-row
                          class="attention"
                          .narrow=${this.narrow}
                          .manifest=${this._manifest}
                          .diagnosticHandler=${this._diagnosticHandler}
                          .entities=${this._entities}
                          .data=${data}
                          .dependents=${
                            data.entry.entry_id === lastEntryId
                              ? dependents
                              : undefined
                          }
                          data-entry-id=${data.entry.entry_id}
                        ></ha-config-entry-row>`
                    )}
                  </div>
                `
              : nothing
          }
          ${
            dependencyOnly ||
            dependentsLoading ||
            (setUpInPanel && normalEntries.length === 0)
              ? nothing
              : html`<div class="section">
                  <h3 class="section-header">
                    ${
                      this._manifest?.integration_type
                        ? this._i18n.localize(
                            `ui.panel.config.integrations.integration_page.entries_${this._manifest.integration_type}`
                          )
                        : this._i18n.localize(
                            `ui.panel.config.integrations.integration_page.entries`
                          )
                    }
                  </h3>
                  ${
                    filteredNormalData.length === 0
                      ? html`<div class="card-content no-entries">
                          ${
                            this._filter
                              ? this._i18n.localize(
                                  "ui.panel.config.integrations.none_found"
                                )
                              : this._manifest &&
                                  !this._manifest.config_flow &&
                                  this._hassConfig.config.components.find(
                                    (comp) => comp.split(".")[0] === this.domain
                                  )
                                ? this._i18n.localize(
                                    "ui.panel.config.integrations.integration_page.yaml_entry"
                                  )
                                : this._i18n.localize(
                                    "ui.panel.config.integrations.integration_page.no_entries"
                                  )
                          }
                        </div>`
                      : html`
                          ${filteredNormalData.map(
                            (data) =>
                              html`<ha-config-entry-row
                                .narrow=${this.narrow}
                                .manifest=${this._manifest}
                                .diagnosticHandler=${this._diagnosticHandler}
                                .entities=${this._entities}
                                .data=${data}
                                .dependents=${
                                  data.entry.entry_id === lastEntryId
                                    ? dependents
                                    : undefined
                                }
                                data-entry-id=${data.entry.entry_id}
                              ></ha-config-entry-row>`
                          )}
                        `
                  }
                </div>`
          }
          ${
            dependents.length
              ? html`<div class="section">
                  <h3 class="section-header">
                    ${this._i18n.localize(
                      "ui.panel.config.integrations.integration_page.used_by"
                    )}
                  </h3>
                  ${this._renderDependents(dependents)}
                </div>`
              : nothing
          }
        </div>
      </hass-subpage>
    `;
  }

  private _getDependents = memoizeOne(
    (
      domain: string,
      manifests: DomainManifestLookup | undefined,
      localize: LocalizeFunc,
      language: string
    ) =>
      Object.values(manifests ?? {})
        .filter(
          // System integrations, like Default Configuration, are not useful to list.
          (manifest) =>
            manifest.integration_type !== "system" &&
            manifest.dependencies?.includes(domain)
        )
        // The manifests come in no fixed order.
        .sort((a, b) =>
          stringCompare(
            domainToName(localize, a.domain, a),
            domainToName(localize, b.domain, b),
            language
          )
        )
  );

  private _renderDependents(dependents: IntegrationManifest[]) {
    return html`<ha-list-base>
      ${dependents.map(
        (manifest) =>
          html`<ha-list-item-button
            class="dependent"
            href=${`/config/integrations/integration/${manifest.domain}`}
          >
            <img
              slot="start"
              alt=""
              src=${brandsUrl(
                {
                  domain: manifest.domain,
                  type: "icon@2x",
                  darkOptimized: this._ui.darkMode,
                },
                this._hassConfig.auth.data.hassUrl
              )}
              crossorigin="anonymous"
              referrerpolicy="no-referrer"
            />
            <div slot="headline">
              ${domainToName(this._i18n.localize, manifest.domain, manifest)}
            </div>
            <ha-icon-next slot="end"></ha-icon-next>
          </ha-list-item-button>`
      )}
    </ha-list-base>`;
  }

  private _onImageLoad(ev) {
    ev.target.style.display = "inline-block";
  }

  private _onImageError(ev) {
    ev.target.style.display = "none";
  }

  private async _highlightEntry() {
    await nextRender();
    const entryId = this._searchParms.get("config_entry")!;
    this._configEntryRows.forEach((entry) =>
      entry.classList.remove("highlight")
    );
    const row = Array.from(this._configEntryRows).find(
      (entry) => entry.dataset.entryId === entryId
    );
    if (row) {
      row.scrollIntoView({
        block: "start",
      });
      row.classList.add("highlight");
    }
  }

  private _continueFlow(ev) {
    showConfigFlowDialog(this, {
      continueFlowId: ev.target.flow.flow_id,
      navigateToResult: true,
      dialogClosedCallback: () => {
        // this._handleFlowUpdated();
      },
    });
  }

  private async _fetchManifest() {
    if (!this.domain) {
      return;
    }
    this._manifest = await fetchIntegrationManifest(this._api, this.domain);
    if (
      this._manifest.integration_type &&
      !["device", "hub", "service"].includes(this._manifest.integration_type)
    ) {
      this._extraConfigEntries = await getConfigEntries(this._api, {
        domain: this.domain,
      });
    }
  }

  private async _fetchDiagnostics() {
    if (
      !this.domain ||
      !isComponentLoaded(this._hassConfig.config, "diagnostics")
    ) {
      return;
    }
    try {
      this._diagnosticHandler = await fetchDiagnosticHandler(
        this._api.callWS,
        this.domain
      );
    } catch (_err: any) {
      // No issue, as diagnostics are not required
    }
  }

  private async _fetchAllSubEntries(entries: ConfigEntry[]) {
    const fetchId = ++this._subEntriesFetchId;
    const entriesWithSubs = entries.filter((e) => e.num_subentries > 0);
    if (!entriesWithSubs.length) {
      this._subEntries = {};
      return;
    }
    const results: Record<string, SubEntry[]> = {};
    await Promise.all(
      entriesWithSubs.map(async (entry) => {
        try {
          results[entry.entry_id] = (
            await getSubEntries(this._api.callWS, entry.entry_id)
          ).sort((a, b) =>
            caseInsensitiveStringCompare(
              a.title,
              b.title,
              this._i18n.locale.language
            )
          );
        } catch {
          results[entry.entry_id] = [];
        }
      })
    );
    if (fetchId !== this._subEntriesFetchId) {
      return;
    }
    this._subEntries = results;
  }

  private _buildEntryData = (
    entries: ConfigEntry[],
    devices: HomeAssistant["devices"],
    subEntries: Record<string, SubEntry[]>,
    language: string,
    localize: LocalizeFunc
  ): ConfigEntryData[] => {
    // We intentially don't pass states as parameter as it's only a fallback
    // and we want to avoid unnecessary recomputations when states change
    const sortDevices = (a: DeviceRegistryEntry, b: DeviceRegistryEntry) =>
      caseInsensitiveStringCompare(
        computeDeviceNameDisplay(a, localize) || "",
        computeDeviceNameDisplay(b, localize) || "",
        language
      );

    return entries.map((entry) => {
      const allDevices = Object.values(devices).filter((device) =>
        device.config_entries.includes(entry.entry_id)
      );

      const entrySubs = (subEntries[entry.entry_id] || []).map(
        (sub): SubEntryData => {
          const subDevs = allDevices
            .filter(
              (d) =>
                d.config_entries_subentries[entry.entry_id]?.includes(
                  sub.subentry_id
                ) && d.entry_type !== "service"
            )
            .sort(sortDevices);
          const subServices = allDevices
            .filter(
              (d) =>
                d.config_entries_subentries[entry.entry_id]?.includes(
                  sub.subentry_id
                ) && d.entry_type === "service"
            )
            .sort(sortDevices);
          return { subEntry: sub, devices: subDevs, services: subServices };
        }
      );

      const ownDevices = allDevices
        .filter(
          (d) =>
            (!d.config_entries_subentries[entry.entry_id]?.length ||
              d.config_entries_subentries[entry.entry_id][0] === null) &&
            d.entry_type !== "service"
        )
        .sort(sortDevices);

      const ownServices = allDevices
        .filter(
          (d) =>
            (!d.config_entries_subentries[entry.entry_id]?.length ||
              d.config_entries_subentries[entry.entry_id][0] === null) &&
            d.entry_type === "service"
        )
        .sort(sortDevices);

      return {
        entry,
        devices: ownDevices,
        services: ownServices,
        subEntries: entrySubs,
      };
    });
  };

  private _buildNormalEntryData = memoizeOne(this._buildEntryData);

  private _buildAttentionEntryData = memoizeOne(this._buildEntryData);

  private _normalEntries = memoizeOne(
    (
      data: ConfigEntry[],
      language: HomeAssistant["locale"]["language"]
    ): ConfigEntry[] =>
      data
        .filter(
          (entry) =>
            entry.source !== "ignore" && !ERROR_STATES.includes(entry.state)
        )
        .sort((a, b) => {
          if (Boolean(a.disabled_by) !== Boolean(b.disabled_by)) {
            return a.disabled_by ? 1 : -1;
          }
          return caseInsensitiveStringCompare(a.title, b.title, language);
        })
  );

  private _attentionEntries = memoizeOne((data: ConfigEntry[]): ConfigEntry[] =>
    data.filter((entry) => ERROR_STATES.includes(entry.state))
  );

  private _discoveryFlows = memoizeOne(
    (
      data: DataEntryFlowProgressExtended[],
      language: HomeAssistant["locale"]["language"]
    ): DataEntryFlowProgressExtended[] =>
      data
        .filter((flow) => !ATTENTION_SOURCES.includes(flow.context.source))
        .sort((a, b) =>
          caseInsensitiveStringCompare(
            a.localized_title || "zzz",
            b.localized_title || "zzz",
            language
          )
        )
  );

  private _attentionFlows = memoizeOne(
    (data: DataEntryFlowProgressExtended[]): DataEntryFlowProgressExtended[] =>
      data.filter((flow) => ATTENTION_SOURCES.includes(flow.context.source))
  );

  private _filterTree = memoizeOne(
    (
      data: ConfigEntryData[],
      filter: string,
      areas: HomeAssistant["areas"]
    ): ConfigEntryData[] => {
      if (!filter) {
        return data;
      }

      const DEVICE_KEYS = [
        "name",
        "manufacturer",
        "model",
        "model_id",
        "sw_version",
        "area",
      ];

      const buildDeviceSearchable = (device: DeviceRegistryEntry) => ({
        device,
        name: device.name_by_user || device.name || "",
        manufacturer: device.manufacturer || "",
        model: device.model || "",
        model_id: device.model_id || "",
        sw_version: device.sw_version || "",
        area: device.area_id ? areas[device.area_id]?.name || "" : "",
      });

      const matchDevices = (devices: DeviceRegistryEntry[]) =>
        multiTermSearch(
          devices.map(buildDeviceSearchable),
          filter,
          DEVICE_KEYS,
          undefined,
          { keys: DEVICE_KEYS }
        ).map((r) => r.device);

      const TITLE_KEYS = ["title"];

      const titleMatches = (title: string) =>
        multiTermSearch([{ title }], filter, TITLE_KEYS, undefined, {
          keys: TITLE_KEYS,
        }).length > 0;

      const result: ConfigEntryData[] = [];

      for (const entryData of data) {
        if (titleMatches(entryData.entry.title)) {
          result.push(entryData);
          continue;
        }

        const filteredDevices = matchDevices(entryData.devices);
        const filteredServices = matchDevices(entryData.services);

        const filteredSubEntries = entryData.subEntries
          .map((subData): SubEntryData | null => {
            if (titleMatches(subData.subEntry.title)) {
              return subData;
            }
            const subDevices = matchDevices(subData.devices);
            const subServices = matchDevices(subData.services);
            if (subDevices.length || subServices.length) {
              return {
                subEntry: subData.subEntry,
                devices: subDevices,
                services: subServices,
              };
            }
            return null;
          })
          .filter((s): s is SubEntryData => s !== null);

        if (
          filteredDevices.length ||
          filteredServices.length ||
          filteredSubEntries.length
        ) {
          result.push({
            entry: entryData.entry,
            devices: filteredDevices,
            services: filteredServices,
            subEntries: filteredSubEntries,
          });
        }
      }

      return result;
    }
  );

  private _filterNormalTree = memoizeOne(
    (data: ConfigEntryData[], filter: string, areas: HomeAssistant["areas"]) =>
      this._filterTree(data, filter, areas)
  );

  private _filterFlowTree = (
    data: DataEntryFlowProgressExtended[],
    filter: string
  ): DataEntryFlowProgressExtended[] => {
    if (!filter) {
      return data;
    }

    const TITLE_KEYS = ["localized_title"];

    return multiTermSearch(
      data.filter((item) => item.localized_title),
      filter,
      TITLE_KEYS,
      undefined,
      { keys: TITLE_KEYS }
    );
  };

  private _filterDiscoveryTree = memoizeOne(
    (data: DataEntryFlowProgressExtended[], filter: string) =>
      this._filterFlowTree(data, filter)
  );

  private _filterAttentionFlowTree = memoizeOne(
    (data: DataEntryFlowProgressExtended[], filter: string) =>
      this._filterFlowTree(data, filter)
  );

  private _filterAttentionTree = memoizeOne(
    (data: ConfigEntryData[], filter: string, areas: HomeAssistant["areas"]) =>
      this._filterTree(data, filter, areas)
  );

  private _handleSearchChange(ev: HASSDomTargetEvent<HaInputSearch>) {
    this._filter = ev.target.value ?? "";

    this._writeUrl(true);
  }

  private _flushUrl() {
    this._queryParams.flush();
  }

  private _writeUrl(debounced = false) {
    this._queryParams.write({ search: this._filter }, debounced);
  }

  private _applyUrl() {
    const searchParams = this._queryParams.searchParams();

    if (!searchParams) {
      return;
    }

    const search = integrationSearchFromUrl(searchParams);

    if (search !== undefined) {
      this._filter = search;
    }

    this._writeUrl();
  }

  private async _handleEnableDebugLogging() {
    const integration = this.domain;
    await setIntegrationLogLevel(
      this._api.callWS,
      integration,
      LogSeverity[LogSeverity.DEBUG],
      "once"
    );
  }

  private _showLiveLog() {
    showLiveLogDialog(this, {
      domain: this.domain,
      name: domainToName(this._i18n.localize, this.domain, this._manifest),
    });
  }

  private async _handleDisableDebugLogging(ev: Event) {
    // Stop propagation since otherwise we end up here twice while we await the log level change.
    ev.stopPropagation();
    const integration = this.domain;
    const request = this._debugLogRequest;
    await setIntegrationLogLevel(
      this._api.callWS,
      integration,
      LogSeverity[LogSeverity.NOTSET],
      "once"
    );
    if (request !== this._debugLogRequest) {
      return;
    }
    const logFileDownloadUnavailableReason =
      getCoreLogFileDownloadUnavailableReason(this._hassConfig.config);
    if (logFileDownloadUnavailableReason) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.logs.log_file_disabled_title"
        ),
        text: this._i18n.localize(
          `ui.panel.config.logs.log_file_disabled_debug_download.${logFileDownloadUnavailableReason}`
        ),
      });
      return;
    }
    this._debugLogReady = true;
  }

  // Also invalidates pending disable requests so they can't restore the alert.
  private _resetDebugLogReady() {
    this._debugLogReady = false;
    this._debugLogRequest++;
  }

  private async _downloadDebugLog() {
    const integration = this.domain;
    const timeString = new Date().toISOString().replace(/:/g, "-");
    const logFileName = `home-assistant_${integration}_${timeString}.log`;
    const signedUrl = await getSignedPath(
      this._api.callWS,
      getErrorLogDownloadUrl(this._hassConfig.config)
    );
    fileDownload(signedUrl.path, logFileName);
  }

  private _getEntities = memoizeOne(
    (
      configEntry: ConfigEntry[],
      entityRegistryEntries: EntityRegistryEntry[]
    ): EntityRegistryEntry[] => {
      if (!entityRegistryEntries) {
        return [];
      }
      const entryIds = configEntry.map((entry) => entry.entry_id);
      return entityRegistryEntries.filter(
        (entity) =>
          entity.config_entry_id && entryIds.includes(entity.config_entry_id)
      );
    }
  );

  private _getDevices = memoizeOne(
    (
      configEntry: ConfigEntry[],
      deviceRegistryEntries: HomeAssistant["devices"]
    ): DeviceRegistryEntry[] => {
      if (!deviceRegistryEntries) {
        return [];
      }
      const entryIds = configEntry.map((entry) => entry.entry_id);
      return Object.values(deviceRegistryEntries).filter((device) =>
        device.config_entries.some((entryId) => entryIds.includes(entryId))
      );
    }
  );

  private _configPanelName(domain: string, configPanel: string): string {
    // Use the name the Connectivity page shows, like "Zigbee" for ZHA.
    const page = configSections.connectivity.find(
      (section) =>
        ensureArray(section.component)?.includes(domain) ||
        section.path === `/${configPanel}`
    );
    return page
      ? this._i18n.localize(
          `ui.panel.config.dashboard.${page.translationKey}.main`
        )
      : domainToName(this._i18n.localize, domain, this._manifest);
  }

  private _addDevice() {
    protocolIntegrationPicked(
      this,
      this._api.callWS,
      this._i18n.localize,
      this._i18n.loadBackendTranslation,
      this._hassConfig.config,
      this.domain
    );
  }

  private async _addIntegration() {
    if (!this._manifest?.config_flow) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.integrations.config_flow.yaml_only_title"
        ),
        text: this._i18n.localize(
          "ui.panel.config.integrations.config_flow.yaml_only"
        ),
      });
      return;
    }
    showAddIntegrationDialog(this, {
      domain: this.domain,
      navigateToResult: true,
    });
  }

  private async _addSubEntry(ev) {
    const flowType = ev.target.flowType;

    const configEntries = this._domainConfigEntries(
      this.domain,
      this._extraConfigEntries || this.configEntries
    ).filter(
      (entry) =>
        entry.source !== "ignore" &&
        Object.prototype.hasOwnProperty.call(
          entry.supported_subentry_types,
          flowType
        )
    );

    if (!configEntries.length) {
      return;
    }

    if (configEntries.length === 1 && configEntries[0].state === "loaded") {
      showSubConfigFlowDialog(this, configEntries[0], flowType, {
        startFlowHandler: configEntries[0].entry_id,
      });
      return;
    }

    showPickConfigEntryDialog(this, {
      domain: this.domain,
      subFlowType: flowType,
      configEntries,
      configEntryPicked: (entry) => {
        showSubConfigFlowDialog(this, entry, flowType, {
          startFlowHandler: entry.entry_id,
        });
      },
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .container {
          display: flex;
          flex-wrap: wrap;
          margin: auto;
          max-width: var(--ha-content-width-wide);
          padding: 32px var(--ha-content-gutter);
        }
        :host([narrow]) .container {
          padding: 16px;
        }
        .container > * {
          flex-grow: 1;
        }
        .header {
          display: flex;
          flex-wrap: wrap;
          gap: var(--ha-space-6);
          align-items: center;
          justify-content: space-between;
          margin-bottom: 24px;
        }
        .title-container {
          display: flex;
          align-items: center;
        }
        .title {
          display: flex;
          gap: var(--ha-space-1);
          flex-direction: column;
          justify-content: space-between;
        }
        .title h1 {
          font-family: var(--ha-font-family-body);
          font-size: 32px;
          font-weight: 700;
          line-height: 40px;
          text-align: start;
          text-underline-position: from-font;
          text-decoration-skip-ink: none;
          margin: 0;
        }
        .sub {
          display: flex;
          flex-wrap: wrap;
          gap: 8px 16px;
          align-items: center;
        }
        .card-content {
          padding: 16px 0 8px;
        }
        .card-header {
          padding-bottom: 0;
        }
        .no-entries {
          padding: 12px 16px;
        }
        .logo-container {
          display: flex;
          justify-content: center;
          margin-right: 16px;
          margin-inline-end: 16px;
          margin-inline-start: initial;
          padding: 0 8px;
        }
        .logo-container img {
          width: 80px;
        }
        .version {
          color: var(--secondary-text-color);
        }
        .overview .card-actions {
          padding: 0;
        }
        img {
          max-width: 200px;
          max-height: 100px;
        }

        @keyframes shimmer {
          100% {
            mask-position: left;
          }
        }
        .actions {
          display: flex;
          flex-wrap: wrap;
          gap: var(--ha-space-2);
        }
        ha-input-search {
          width: 100%;
          margin-bottom: var(--ha-space-4);
        }
        .section {
          width: 100%;
        }
        .debug-actions {
          display: flex;
          gap: var(--ha-space-2);
        }
        .section-header {
          margin-inline-start: 16px;
          margin-top: 6px;
          margin-bottom: 6px;
          font-family: var(--ha-font-family-body);
          font-size: 14px;
          font-weight: 500;
          line-height: 20px;
          letter-spacing: 0.10000000149011612px;
          text-align: left;
          text-underline-position: from-font;
          text-decoration-skip-ink: none;
          color: var(--secondary-text-color);
        }
        .integration-info {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
        }
        .integration-info ha-svg-icon {
          min-width: 24px;
          color: var(--mdc-theme-text-icon-on-background);
        }
        .integration-info.marketplace ha-svg-icon {
          color: var(--marketplace-color, #7c4dff);
        }
        .integration-info.warn ha-svg-icon {
          color: var(--warning-color);
        }
        .integration-info.error ha-svg-icon {
          color: var(--error-color);
        }
        .integration-info.info ha-svg-icon {
          color: var(--info-color);
        }
        .quality-scale {
          mask: linear-gradient(-60deg, #000 30%, #0005, #000 70%) right/350%
            100%;
          animation: shimmer 2.5s infinite;
        }
        ha-svg-icon.bronze-quality {
          color: #cd7f32;
        }
        ha-svg-icon.silver-quality {
          color: silver;
        }
        ha-svg-icon.gold-quality {
          color: gold;
        }
        ha-svg-icon.platinum-quality {
          color: #727272;
        }
        ha-svg-icon.legacy-quality {
          color: var(--mdc-theme-text-icon-on-background, rgba(0, 0, 0, 0.38));
          animation: unset;
        }
        ha-list-base {
          border: var(--ha-border-width-sm) solid var(--divider-color);
          border-radius: var(--ha-border-radius-md);
          overflow: hidden;
        }
        ha-list-base.discovered {
          background-color: var(--ha-color-fill-success-quiet-resting);
        }
        ha-list-base.attention {
          background-color: var(--ha-color-fill-warning-quiet-resting);
        }
        ha-list-item-base + ha-list-item-base {
          border-top: var(--ha-border-width-sm) solid var(--divider-color);
        }
        ha-list-item-base.discovered {
          --ha-row-item-min-height: 72px;
        }
        ha-list-item-button.dependent {
          --ha-row-item-min-height: 72px;
        }
        ha-list-item-button.dependent + ha-list-item-button.dependent {
          border-top: var(--ha-border-width-sm) solid var(--divider-color);
        }
        ha-list-item-button.dependent img {
          width: 40px;
          height: 40px;
          object-fit: contain;
        }
        ha-list-item-base.config_entry {
          position: relative;
        }
        ha-list-item-base.config_entry::after {
          position: absolute;
          top: 0;
          right: 0;
          bottom: 0;
          left: 0;
          opacity: 0.12;
          pointer-events: none;
          content: "";
        }
        ha-config-entry-row {
          display: block;
          margin-bottom: 16px;
          scroll-margin-top: var(--ha-space-10);
        }
        a {
          text-decoration: none;
        }
        .warning {
          color: var(--error-color);
        }
        ha-list-base {
          margin-top: 8px;
          margin-bottom: 8px;
        }
        a[slot="toolbar-icon"] {
          color: var(--sidebar-icon-color);
        }
        ha-svg-icon.open-external {
          min-width: 14px;
          width: 14px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-integration-page": HaConfigIntegrationPage;
  }
}
