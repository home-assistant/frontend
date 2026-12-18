import { mdiFilterVariant, mdiPlus } from "@mdi/js";
import type { IFuseOptions } from "fuse.js";
import Fuse from "fuse.js";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { QueryParamsController } from "../../../common/controllers/query-params-controller";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { deepActiveElement } from "../../../common/dom/deep-active-element";
import type { HASSDomTargetEvent } from "../../../common/dom/fire_event";
import {
  PROTOCOL_INTEGRATIONS,
  protocolIntegrationPicked,
} from "../../../common/integrations/protocolIntegrationPicked";
import { navigate } from "../../../common/navigate";
import { caseInsensitiveStringCompare } from "../../../common/string/compare";
import {
  integrationsLinkFromUrl,
  integrationsQueryParamConfig,
  integrationsQueryParams,
} from "../../../common/url/integrations-query-params";
import { extractSearchParam } from "../../../common/url/search-params";
import { nextRender } from "../../../common/util/render-status";
import "../../../components/ha-button";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../components/input/ha-input-search";
import type { ConfigEntry } from "../../../data/config_entries";
import { getConfigEntries } from "../../../data/config_entries";
import { ConnectionSubscriptionController } from "../../../data/connection-subscription-controller";
import {
  apiContext,
  configContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../../data/context";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import { subscribeEntityRegistry } from "../../../data/entity/entity_registry";
import { fetchEntitySourcesWithCache } from "../../../data/entity/entity_sources";
import type {
  IntegrationLogInfo,
  IntegrationManifest,
} from "../../../data/integration";
import {
  domainToName,
  fetchIntegrationManifest,
  fetchIntegrationManifests,
  subscribeLogInfo,
} from "../../../data/integration";
import {
  findIntegration,
  getIntegrationDescriptions,
} from "../../../data/integrations";
import { scanUSBDevices } from "../../../data/usb";
import { showConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-config-flow";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import type { ImprovDiscoveredDevice } from "../../../external_app/external_messaging";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-tabs-subpage";
import type { HassTabsSubpage } from "../../../layouts/hass-tabs-subpage";
import {
  childPanelReadyContext,
  type RegisterChildPanelReady,
} from "../../../layouts/panel-ready";
import {
  KeyboardShortcutMixin,
  renderAddShortcutTooltip,
} from "../../../mixins/keyboard-shortcut-mixin";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistant, Route } from "../../../types";
import { configSections } from "../config-sections";
import { isHelperDomain } from "../helpers/const";
import "./ha-config-flow-card";
import type { DataEntryFlowProgressExtended } from "./ha-config-integrations";
import "./ha-disabled-config-entry-card";
import "./ha-ignored-config-entry-card";
import "./ha-integration-card";
import type { HaIntegrationCard } from "./ha-integration-card";
import "./ha-integration-overflow-menu";
import { showAddIntegrationDialog } from "./show-add-integration-dialog";
import { showSingleConfigEntryWarning } from "./show-single-config-entry-warning";
import {
  canIgnoreConfigFlow,
  ignoreConfigFlow,
} from "../../../data/config_flow";
import { hasRejectedItems } from "../../../common/util/promise-all-settled-results";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";

export interface ConfigEntryExtended extends Omit<ConfigEntry, "entry_id"> {
  entry_id?: string;
  localized_domain_name?: string;
}

const groupByIntegration = (
  entries: ConfigEntryExtended[]
): Map<string, ConfigEntryExtended[]> => {
  const result = new Map();
  entries.forEach((entry) => {
    if (result.has(entry.domain)) {
      result.get(entry.domain).push(entry);
    } else {
      result.set(entry.domain, [entry]);
    }
  });
  return result;
};

const getLocalizedDomainName = (
  entry: ConfigEntryExtended,
  manifests: Record<string, IntegrationManifest>,
  localize: HomeAssistant["localize"]
): string =>
  entry.localized_domain_name && entry.localized_domain_name !== entry.domain
    ? entry.localized_domain_name
    : domainToName(localize, entry.domain, manifests[entry.domain]);

const sortConfigEntriesByName = (
  entries: ConfigEntryExtended[],
  manifests: Record<string, IntegrationManifest>,
  localize: HomeAssistant["localize"],
  language: string
): ConfigEntryExtended[] =>
  entries.sort(
    (entryA, entryB) =>
      caseInsensitiveStringCompare(
        getLocalizedDomainName(entryA, manifests, localize),
        getLocalizedDomainName(entryB, manifests, localize),
        language
      ) ||
      caseInsensitiveStringCompare(
        entryA.title || entryA.domain,
        entryB.title || entryB.domain,
        language
      )
  );

@customElement("ha-config-integrations-dashboard")
class HaConfigIntegrationsDashboard extends KeyboardShortcutMixin(LitElement) {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public configEntries?: ConfigEntryExtended[];

  @property({ attribute: false })
  public configEntriesInProgress?: DataEntryFlowProgressExtended[];

  @state() private _improvDiscovered = new Map<
    string,
    ImprovDiscoveredDevice
  >();

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @state()
  private _entityRegistryEntries: EntityRegistryEntry[] = [];

  @state()
  private _manifests: Record<string, IntegrationManifest> = {};

  @state() private _domainEntities: Record<string, string[]> = {};

  private _extraFetchedManifests?: Set<string>;

  @state() private _showIgnored = false;

  @state() private _showDisabled = false;

  @state() private _hashParams = new URLSearchParams(
    window.location.hash.substring(1)
  );

  @state() private _filter = "";

  @state() private _logInfos?: Record<string, IntegrationLogInfo>;

  @query("ha-input-search") private _searchInput!: HaInputSearch;

  @query("hass-tabs-subpage") private _tabsSubpage?: HassTabsSubpage;

  private _resolveInitialRender?: () => void;

  private _initialRenderComplete = new Promise<void>((resolve) => {
    this._resolveInitialRender = resolve;
  });

  private _childReadyRegistered = false;

  // The page can first be opened on /add, which sends itself on to the page
  private _queryParams = new QueryParamsController(
    this,
    integrationsQueryParamConfig,
    {
      enabled: () => true,
      navigated: () => this._applyUrl(),
      path: "/config/integrations/dashboard",
    }
  );

  @consume({ context: childPanelReadyContext, subscribe: true })
  private _registerChildPanelReady?: RegisterChildPanelReady;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeEntityRegistry(connection, (entries) => {
          this._entityRegistryEntries = entries;
        }),
    });
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeLogInfo(connection, (log_infos) => {
          const logInfoLookup: Record<string, IntegrationLogInfo> = {};
          for (const log_info of log_infos) {
            logInfoLookup[log_info.domain] = log_info;
          }
          this._logInfos = logInfoLookup;
        }),
    });
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener(
      "improv-discovered-device",
      this._handleImprovDiscovered
    );
    window.removeEventListener(
      "improv-device-setup-done",
      this._reScanImprovDevices
    );
  }

  private _filterConfigEntries = memoizeOne(
    (
      components: string[],
      manifests: Record<string, IntegrationManifest>,
      configEntries: ConfigEntryExtended[],
      entityEntries: EntityRegistryEntry[],
      localize: HomeAssistant["localize"],
      language: string,
      filter?: string
    ): [
      [string, ConfigEntryExtended[]][],
      ConfigEntryExtended[],
      ConfigEntryExtended[],
    ] => {
      const entryDomains = new Set(configEntries.map((entry) => entry.domain));

      // An integration loaded as a dependency of another is not set up in YAML.
      const dependencies = new Set<string>();
      for (const component of components) {
        manifests[component.split(".")[0]]?.dependencies?.forEach((domain) =>
          dependencies.add(domain)
        );
      }

      const domains = new Set<string>();

      for (const component of components) {
        const componentDomain = component.split(".")[0];
        const manifest = manifests[componentDomain];
        if (
          !entryDomains.has(componentDomain) &&
          !dependencies.has(componentDomain) &&
          manifest &&
          !manifest.config_flow &&
          (!manifest.integration_type ||
            ["device", "hub", "service", "integration"].includes(
              manifest.integration_type!
            ))
        ) {
          domains.add(componentDomain);
        }
      }

      const nonConfigEntry: ConfigEntryExtended[] = [...domains].map(
        (domain) => ({
          domain,
          localized_domain_name: domainToName(
            localize,
            domain,
            manifests[domain]
          ),
          title: domain,
          source: "yaml",
          state: "loaded",
          supports_options: false,
          supports_remove_device: false,
          supports_unload: false,
          supports_reconfigure: false,
          supported_subentry_types: {},
          num_subentries: 0,
          pref_disable_new_entities: false,
          pref_disable_polling: false,
          disabled_by: null,
          reason: null,
          error_reason_translation_domain: null,
          error_reason_translation_key: null,
          error_reason_translation_placeholders: null,
        })
      );

      const allEntries = [
        ...configEntries.filter(
          (entry) =>
            entry.supports_options ||
            this._manifests[entry.domain]?.integration_type !== "hardware" ||
            entityEntries.some(
              (entity) => entity.config_entry_id === entry.entry_id
            )
        ),
        ...nonConfigEntry,
      ];

      let filteredConfigEntries: ConfigEntryExtended[];
      const ignored: ConfigEntryExtended[] = [];
      const disabled: ConfigEntryExtended[] = [];
      const integrations: ConfigEntryExtended[] = [];
      if (filter) {
        const options: IFuseOptions<ConfigEntryExtended> = {
          keys: ["domain", "localized_domain_name", "title"],
          isCaseSensitive: false,
          minMatchCharLength: Math.min(filter.length, 2),
          threshold: 0.2,
        };
        const fuse = new Fuse(allEntries, options);
        filteredConfigEntries = fuse
          .search(filter)
          .map((result) => result.item);
      } else {
        filteredConfigEntries = allEntries;
      }

      for (const entry of filteredConfigEntries) {
        if (entry.source === "ignore") {
          ignored.push(entry);
        } else if (entry.disabled_by !== null) {
          disabled.push(entry);
        } else {
          integrations.push(entry);
        }
      }
      return [
        Array.from(groupByIntegration(integrations)).sort((groupA, groupB) =>
          caseInsensitiveStringCompare(
            groupA[1][0].localized_domain_name || groupA[0],
            groupB[1][0].localized_domain_name || groupB[0],
            language
          )
        ),
        sortConfigEntriesByName(ignored, this._manifests, localize, language),
        sortConfigEntriesByName(disabled, this._manifests, localize, language),
      ];
    }
  );

  private _filterConfigEntriesInProgress = memoizeOne(
    (
      configEntriesInProgress: DataEntryFlowProgressExtended[],
      improvDiscovered: Map<string, ImprovDiscoveredDevice>,
      language: string,
      filter?: string
    ): DataEntryFlowProgressExtended[] => {
      let inProgress = [...configEntriesInProgress];

      const improvDiscoveredArray = Array.from(improvDiscovered.values());

      if (improvDiscoveredArray.length) {
        // filter out native flows that have been discovered by both mobile and local bluetooth
        inProgress = inProgress.filter(
          (flow) =>
            !improvDiscoveredArray.some(
              (discovered) => discovered.name === flow.localized_title
            )
        );

        // add mobile flows to the list
        improvDiscovered.forEach((discovered) => {
          inProgress.push({
            flow_id: "external",
            handler: "improv_ble",
            context: {
              title_placeholders: {
                name: discovered.name,
              },
            },
            step_id: "bluetooth_confirm",
            localized_title: discovered.name,
          });
        });
      }

      let filteredEntries: DataEntryFlowProgressExtended[];
      if (filter) {
        const options: IFuseOptions<DataEntryFlowProgressExtended> = {
          keys: ["handler", "localized_title"],
          isCaseSensitive: false,
          minMatchCharLength: Math.min(filter.length, 2),
          threshold: 0.2,
          ignoreDiacritics: true,
        };
        const fuse = new Fuse(inProgress, options);
        filteredEntries = fuse.search(filter).map((result) => result.item);
      } else {
        filteredEntries = inProgress;
      }
      return filteredEntries.sort((a, b) =>
        caseInsensitiveStringCompare(
          a.localized_title || a.handler,
          b.localized_title || b.handler,
          language
        )
      );
    }
  );

  protected willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);

    if (!this.hasUpdated) {
      this._applyUrl();
    }
  }

  protected firstUpdated(changed: PropertyValues<this>) {
    super.firstUpdated(changed);
    this._fetchManifests();
    this._fetchEntitySources();
    this._handleRouteChanged();
    this._scanUSBDevices();
    this._scanImprovDevices();
  }

  protected updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (!this._childReadyRegistered && this._registerChildPanelReady) {
      this._registerChildPanelReady(this._initialRenderComplete);
      this._childReadyRegistered = true;
    }
    if (changed.has("route")) {
      this._handleRouteChanged();
    }
    if (
      (this._hashParams.has("config_entry") ||
        this._hashParams.has("domain")) &&
      changed.has("configEntries") &&
      !changed.get("configEntries") &&
      this.configEntries
    ) {
      this._highlightEntry();
    }
    if (
      changed.has("configEntriesInProgress") &&
      this.configEntriesInProgress
    ) {
      this._fetchIntegrationManifests(
        this.configEntriesInProgress.map((flow) => flow.handler)
      );
    }
    if (changed.has("configEntries") && this.configEntries) {
      this._fetchIntegrationManifests(
        this.configEntries.map((entry) => entry.domain)
      );
    }

    if (this.configEntries && this.configEntriesInProgress) {
      this._resolveInitialRender?.();
      this._resolveInitialRender = undefined;

      const activeElement = deepActiveElement();

      if (
        activeElement instanceof HTMLInputElement ||
        activeElement instanceof HTMLTextAreaElement ||
        activeElement instanceof HTMLSelectElement ||
        (activeElement as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }

      this._tabsSubpage?.focusContentScroller();
    }
  }

  protected render() {
    if (!this.configEntries || !this.configEntriesInProgress) {
      return html`<hass-loading-screen
        .narrow=${this.narrow}
      ></hass-loading-screen>`;
    }
    const [integrations, ignoredConfigEntries, disabledConfigEntries] =
      this._filterConfigEntries(
        this._hassConfig.config.components,
        this._manifests,
        this.configEntries,
        this._entityRegistryEntries,
        this._i18n.localize,
        this._i18n.locale.language,
        this._filter
      );
    const configEntriesInProgress = this._filterConfigEntriesInProgress(
      this.configEntriesInProgress,
      this._improvDiscovered,
      this._i18n.locale.language,
      this._filter
    );
    const ignorableFlows = configEntriesInProgress.filter(canIgnoreConfigFlow);

    const showDisabledBadge =
      !this._showDisabled && this.narrow && disabledConfigEntries.length > 0;

    const filterMenu = html`
      <div slot=${ifDefined(this.narrow ? "toolbar-icon" : undefined)}>
        <div class="menu-badge-container">
          ${
            showDisabledBadge
              ? html`<span class="badge" aria-hidden="true"
                  >${disabledConfigEntries.length}</span
                >`
              : ""
          }
          <ha-dropdown multi @wa-select=${this._handleMenuAction}>
            <ha-icon-button
              slot="trigger"
              .label=${
                showDisabledBadge
                  ? this._i18n.localize(
                      "ui.panel.config.integrations.filters_disabled_hidden",
                      { number: disabledConfigEntries.length }
                    )
                  : this._i18n.localize("ui.panel.config.integrations.filters")
              }
              .path=${mdiFilterVariant}
            >
            </ha-icon-button>
            <ha-dropdown-item
              type="checkbox"
              .checked=${this._showIgnored}
              value="show-ignored"
            >
              ${this._i18n.localize(
                "ui.panel.config.integrations.ignore.show_ignored"
              )}
            </ha-dropdown-item>
            <ha-dropdown-item
              type="checkbox"
              .checked=${this._showDisabled}
              value="show-disabled"
            >
              ${this._i18n.localize(
                "ui.panel.config.integrations.disable.show_disabled"
              )}
            </ha-dropdown-item>
          </ha-dropdown>
        </div>
        ${
          this.narrow
            ? html`
                <ha-integration-overflow-menu
                  slot="toolbar-icon"
                ></ha-integration-overflow-menu>
              `
            : ""
        }
      </div>
    `;

    return html`
      <hass-tabs-subpage
        back-path="/config"
        .route=${this.route}
        .tabs=${configSections.devices}
        has-fab
      >
        ${
          this.narrow
            ? html`
                <div slot="header" class="header">
                  <ha-input-search
                    appearance="outlined"
                    .value=${this._filter}
                    @input=${this._handleSearchChange}
                    @blur=${this._flushUrl}
                    .placeholder=${this._i18n.localize(
                      "ui.panel.config.integrations.search"
                    )}
                    .accessibleLabel=${this._i18n.localize(
                      "ui.panel.config.integrations.search"
                    )}
                  >
                  </ha-input-search>
                </div>
                ${filterMenu}
              `
            : html`
                <ha-integration-overflow-menu
                  slot="toolbar-icon"
                ></ha-integration-overflow-menu>
                <div class="search">
                  <ha-input-search
                    appearance="outlined"
                    .value=${this._filter}
                    @input=${this._handleSearchChange}
                    @blur=${this._flushUrl}
                    .placeholder=${this._i18n.localize(
                      "ui.panel.config.integrations.search"
                    )}
                    .accessibleLabel=${this._i18n.localize(
                      "ui.panel.config.integrations.search"
                    )}
                  >
                  </ha-input-search>
                  <div class="filters">
                    ${
                      !this._showDisabled && disabledConfigEntries.length
                        ? html`<div class="active-filters">
                            ${this._i18n.localize(
                              "ui.panel.config.integrations.disable.disabled_integrations",
                              { number: disabledConfigEntries.length }
                            )}
                            <ha-button
                              appearance="plain"
                              size="s"
                              @click=${this._toggleShowDisabled}
                            >
                              ${this._i18n.localize(
                                "ui.panel.config.integrations.disable.show"
                              )}
                            </ha-button>
                          </div>`
                        : nothing
                    }
                    ${filterMenu}
                  </div>
                </div>
              `
        }
        ${
          this._showIgnored
            ? html`<h2 class="section-header">
                  ${this._i18n.localize(
                    "ui.panel.config.integrations.ignore.ignored"
                  )}
                </h2>
                <div class="container">
                  ${
                    ignoredConfigEntries.length > 0
                      ? ignoredConfigEntries.map(
                          (entry: ConfigEntryExtended) => html`
                            <ha-ignored-config-entry-card
                              .manifest=${this._manifests[entry.domain]}
                              .entry=${entry}
                              @change=${this._handleFlowUpdated}
                            ></ha-ignored-config-entry-card>
                          `
                        )
                      : html`${this._i18n.localize(
                          "ui.panel.config.integrations.no_ignored_integrations"
                        )}`
                  }
                </div>`
            : ""
        }
        ${
          configEntriesInProgress.length
            ? html`<div class="section-header-row">
                  <h2 class="section-header">
                    ${this._i18n.localize(
                      "ui.panel.config.integrations.discovered"
                    )}
                  </h2>
                  ${
                    ignorableFlows.length >= 2
                      ? html`<ha-button
                          appearance="plain"
                          size="s"
                          @click=${this._ignoreAll}
                        >
                          ${this._i18n.localize(
                            "ui.panel.config.integrations.ignore.ignore_all"
                          )}
                        </ha-button>`
                      : nothing
                  }
                </div>
                <div class="container">
                  ${configEntriesInProgress.map(
                    (flow: DataEntryFlowProgressExtended) => html`
                      <ha-config-flow-card
                        .manifest=${this._manifests[flow.handler]}
                        .flow=${flow}
                        @change=${this._handleFlowUpdated}
                      ></ha-config-flow-card>
                    `
                  )}
                </div>`
            : ""
        }
        ${
          this._showDisabled
            ? html`<h2 class="section-header">
                  ${this._i18n.localize("ui.panel.config.integrations.disabled")}
                </h2>
                <div class="container">
                  ${
                    disabledConfigEntries.length > 0
                      ? disabledConfigEntries.map(
                          (entry: ConfigEntryExtended) => html`
                            <ha-disabled-config-entry-card
                              .entry=${entry}
                              .manifest=${this._manifests[entry.domain]}
                              .entityRegistryEntries=${this._entityRegistryEntries}
                            ></ha-disabled-config-entry-card>
                          `
                        )
                      : html`${this._i18n.localize(
                          "ui.panel.config.integrations.no_disabled_integrations"
                        )}`
                  }
                </div>`
            : ""
        }
        <h2
          class=${classMap({
            "section-header": true,
            // Only shown when there are other sections, but always kept for
            // screen readers so the cards are nested under a heading.
            "visually-hidden": !(
              configEntriesInProgress.length ||
              this._showDisabled ||
              this._showIgnored
            ),
          })}
        >
          ${this._i18n.localize("ui.panel.config.integrations.configured")}
        </h2>
        <div class="container">
          ${
            integrations.length
              ? integrations.map(
                  ([domain, items]) =>
                    html`<ha-integration-card
                      data-domain=${domain}
                      .domain=${domain}
                      .items=${items}
                      .manifest=${this._manifests[domain]}
                      .entityRegistryEntries=${this._entityRegistryEntries}
                      .domainEntities=${this._domainEntities[domain] || []}
                      .logInfo=${
                        this._logInfos ? this._logInfos[domain] : nothing
                      }
                    ></ha-integration-card>`
                )
              : this._filter &&
                  !configEntriesInProgress.length &&
                  !integrations.length &&
                  this.configEntries.length
                ? html`
                    <div class="empty-message">
                      <h3>
                        ${this._i18n.localize(
                          "ui.panel.config.integrations.none_found"
                        )}
                      </h3>
                      <p>
                        ${this._i18n.localize(
                          "ui.panel.config.integrations.none_found_detail"
                        )}
                      </p>
                      <ha-button
                        @click=${this._createFlow}
                        appearance="filled"
                        size="s"
                      >
                        <ha-svg-icon
                          slot="start"
                          .path=${mdiPlus}
                        ></ha-svg-icon>
                        ${this._i18n.localize(
                          "ui.panel.config.integrations.add_integration"
                        )}
                      </ha-button>
                    </div>
                  `
                : // If we have a filter, never show a card
                  this._filter
                  ? ""
                  : // If we're showing 0 cards, show empty state text
                    (!this._showIgnored || ignoredConfigEntries.length === 0) &&
                      (!this._showDisabled ||
                        disabledConfigEntries.length === 0) &&
                      integrations.length === 0
                    ? html`
                        <div class="empty-message">
                          <h3>
                            ${this._i18n.localize(
                              "ui.panel.config.integrations.none"
                            )}
                          </h3>
                          <p>
                            ${this._i18n.localize(
                              "ui.panel.config.integrations.no_integrations"
                            )}
                          </p>
                          <ha-button
                            @click=${this._createFlow}
                            appearance="filled"
                            size="s"
                          >
                            <ha-svg-icon
                              slot="start"
                              .path=${mdiPlus}
                            ></ha-svg-icon>
                            ${this._i18n.localize(
                              "ui.panel.config.integrations.add_integration"
                            )}
                          </ha-button>
                        </div>
                      `
                    : ""
          }
        </div>
        <ha-button slot="fab" id="fab" size="l" @click=${this._createFlow}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.integrations.add_integration")}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-tabs-subpage>
    `;
  }

  private async _scanUSBDevices() {
    if (!isComponentLoaded(this._hassConfig.config, "usb")) {
      return;
    }
    await scanUSBDevices(this._api.callWS);
  }

  private _scanImprovDevices() {
    if (!this._hassConfig.auth.external?.config.canSetupImprov) {
      return;
    }

    window.addEventListener(
      "improv-discovered-device",
      this._handleImprovDiscovered
    );

    window.addEventListener(
      "improv-device-setup-done",
      this._reScanImprovDevices
    );

    this._hassConfig.auth.external!.fireMessage({
      type: "improv/scan",
    });
  }

  private _reScanImprovDevices = () => {
    if (!this._hassConfig.auth.external?.config.canSetupImprov) {
      return;
    }
    this._improvDiscovered = new Map();
    this._hassConfig.auth.external!.fireMessage({
      type: "improv/scan",
    });
  };

  private _handleImprovDiscovered = (ev) => {
    this._fetchManifests(["improv_ble"]);
    this._improvDiscovered.set(ev.detail.name, ev.detail);
    // copy for memoize and reactive updates
    this._improvDiscovered = new Map(Array.from(this._improvDiscovered));
  };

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

  private async _fetchManifests(integrations?: string[]) {
    const fetched = await fetchIntegrationManifests(
      this._api.callWS,
      integrations
    );
    // Make a copy so we can keep track of previously loaded manifests
    // for discovered flows (which are not part of these results)
    const manifests = { ...this._manifests };
    for (const manifest of fetched) {
      manifests[manifest.domain] = manifest;
    }
    this._manifests = manifests;
  }

  private async _fetchIntegrationManifests(integrations: string[]) {
    const manifestsToFetch: string[] = [];
    for (const integration of integrations) {
      if (integration in this._manifests) {
        continue;
      }
      if (this._extraFetchedManifests) {
        if (this._extraFetchedManifests.has(integration)) {
          continue;
        }
      } else {
        this._extraFetchedManifests = new Set();
      }
      this._extraFetchedManifests.add(integration);
      manifestsToFetch.push(integration);
    }
    if (manifestsToFetch.length) {
      await this._fetchManifests(manifestsToFetch);
    }
  }

  private _handleFlowUpdated() {
    this._reScanImprovDevices();
    this._fetchManifests();
  }

  private async _ignoreAll() {
    const ignorable = this._filterConfigEntriesInProgress(
      this.configEntriesInProgress!,
      this._improvDiscovered,
      this._i18n.locale.language,
      this._filter
    ).filter(canIgnoreConfigFlow);
    let ignoreFailed = false;
    const confirmed = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.integrations.ignore.ignore_all_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.integrations.ignore.ignore_all_text",
        { number: ignorable.length }
      ),
      confirmText: this._i18n.localize(
        "ui.panel.config.integrations.ignore.ignore_all"
      ),
      action: async () => {
        const results = await Promise.allSettled(
          ignorable.map((flow) =>
            ignoreConfigFlow(
              this._api.callWS,
              flow.flow_id,
              flow.localized_title || flow.handler
            )
          )
        );
        ignoreFailed = hasRejectedItems(results);
        this._handleFlowUpdated();
      },
    });
    if (confirmed && ignoreFailed) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.integrations.ignore.ignore_all_failed_title"
        ),
        text: this._i18n.localize(
          "ui.panel.config.integrations.ignore.ignore_all_failed_text"
        ),
      });
    }
  }

  private _createFlow() {
    // Keep the search typed so far on the entry the dialog's Back returns to
    this._queryParams.flush();
    showAddIntegrationDialog(this, {
      initialFilter: this._filter,
      navigateToResult: true,
    });
  }

  private _handleMenuAction(ev: HaDropdownSelectEvent) {
    const action = ev.detail.item.value;
    switch (action) {
      case "show-ignored":
        this._showIgnored = !this._showIgnored;
        this._writeUrl();
        break;
      case "show-disabled":
        this._toggleShowDisabled();
        break;
    }
  }

  private _toggleShowDisabled() {
    this._showDisabled = !this._showDisabled;
    this._writeUrl();
  }

  private _handleSearchChange(ev: HASSDomTargetEvent<HaInputSearch>) {
    this._filter = ev.target.value ?? "";

    this._writeUrl(true);
  }

  private _flushUrl() {
    this._queryParams.flush();
  }

  private _writeUrl(debounced = false) {
    this._queryParams.write(
      integrationsQueryParams({
        search: this._filter,
        showIgnored: this._showIgnored,
        showDisabled: this._showDisabled,
      }),
      debounced
    );
  }

  private _applyUrl() {
    const searchParams = this._queryParams.searchParams();

    if (!searchParams) {
      return;
    }

    const link = integrationsLinkFromUrl(searchParams);

    if (link) {
      this._filter = link.search;
      this._showIgnored = link.showIgnored;
      this._showDisabled = link.showDisabled;
    }

    this._writeUrl();
  }

  private async _highlightEntry() {
    await nextRender();
    const entryId = this._hashParams.get("config_entry");
    let domain: string | null;
    if (entryId) {
      const configEntry = this.configEntries!.find(
        (entry) => entry.entry_id === entryId
      );
      if (!configEntry) {
        return;
      }
      domain = configEntry.domain;
    } else {
      domain = this._hashParams.get("domain");
    }
    const card: HaIntegrationCard = this.shadowRoot!.querySelector(
      `[data-domain=${domain}]`
    ) as HaIntegrationCard;
    if (card) {
      card.scrollIntoView({
        block: "center",
      });
      card.classList.add("highlight");
    }
  }

  private async _handleRouteChanged() {
    if (this.route?.path !== "/add") {
      return;
    }
    const brand = extractSearchParam("brand");
    const domain = extractSearchParam("domain");
    // Navigating closes open dialogs, so open them once it has finished
    await navigate("/config/integrations/dashboard", { replace: true });

    if (brand) {
      showAddIntegrationDialog(this, {
        brand,
        navigateToResult: true,
      });
      return;
    }
    if (!domain) {
      return;
    }

    const descriptions = await getIntegrationDescriptions(this._api.callWS);
    const integrations = {
      ...descriptions.core.integration,
      ...descriptions.custom.integration,
    };

    const integration = findIntegration(integrations, domain);

    if (integration?.config_flow) {
      if (integration.single_config_entry) {
        const configEntries = await getConfigEntries(this._api, { domain });
        if (configEntries.length > 0) {
          showSingleConfigEntryWarning(this, { domain });
          return;
        }
      }

      // Integration exists, so we can just create a flow
      const localize = await this._i18n.loadBackendTranslation(
        "title",
        domain,
        false
      );
      if (
        await showConfirmationDialog(this, {
          title: localize("ui.panel.config.integrations.confirm_new", {
            integration: integration.name || domainToName(localize, domain),
          }),
        })
      ) {
        showAddIntegrationDialog(this, {
          domain,
          navigateToResult: true,
        });
      }
      return;
    }

    if (integration?.supported_by) {
      // Integration is an alias, so we can just create a flow
      const localize = await this._i18n.loadBackendTranslation(
        "title",
        domain,
        false
      );
      const supportedIntegration = findIntegration(
        integrations,
        integration.supported_by
      );

      if (!supportedIntegration) {
        return;
      }

      showConfirmationDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.integrations.config_flow.supported_brand_flow",
          {
            supported_brand: integration.name || domainToName(localize, domain),
            flow_domain_name:
              supportedIntegration.name ||
              domainToName(localize, integration.supported_by),
          }
        ),
        confirm: async () => {
          if (
            (PROTOCOL_INTEGRATIONS as readonly string[]).includes(
              integration.supported_by!
            )
          ) {
            protocolIntegrationPicked(
              this,
              this._api.callWS,
              this._i18n.localize,
              this._i18n.loadBackendTranslation,
              this._hassConfig.config,
              integration.supported_by!
            );
            return;
          }
          showConfigFlowDialog(this, {
            dialogClosedCallback: () => {
              this._handleFlowUpdated();
            },
            startFlowHandler: integration.supported_by,
            manifest: await fetchIntegrationManifest(
              this._api,
              integration.supported_by!
            ),
          });
        },
      });
      return;
    }

    // If not an integration or supported brand, try helper else show alert
    if (isHelperDomain(domain)) {
      navigate(`/config/helpers/add?domain=${domain}`, {
        replace: true,
      });
      return;
    }
    const helpers = {
      ...descriptions.core.helper,
      ...descriptions.custom.helper,
    };
    const helper = findIntegration(helpers, domain);
    if (helper) {
      navigate(`/config/helpers/add?domain=${domain}`, {
        replace: true,
      });
      return;
    }
    showAlertDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.integrations.config_flow.error"
      ),
      text: this._i18n.localize(
        "ui.panel.config.integrations.config_flow.no_config_flow"
      ),
    });
  }

  protected supportedShortcuts(): SupportedShortcuts {
    return {
      f: () => this._searchInput.focus(),
    };
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host([narrow]) hass-tabs-subpage {
          --main-title-margin: 0;
        }
        ha-dropdown {
          margin-left: 8px;
          margin-inline-start: 8px;
          margin-inline-end: initial;
          direction: var(--direction);
        }
        .container {
          display: grid;
          grid-template-columns: repeat(
            auto-fill,
            minmax(min(300px, 100%), 1fr)
          );
          gap: var(--ha-space-4);
          padding: var(--ha-space-6) var(--ha-space-4) 0;
          margin: 0;
        }
        .empty-message {
          margin: auto;
          text-align: center;
          grid-column-start: 1;
          grid-column-end: -1;
        }
        .empty-message h3 {
          margin: 0;
          font-family: var(--ha-font-family-heading);
          font-size: var(--ha-font-size-2xl);
          line-height: var(--ha-line-height-condensed);
        }
        ha-input-search {
          flex: 1;
          min-width: 0;
        }
        .header {
          display: flex;
          min-width: 0;
        }
        .search {
          display: flex;
          justify-content: space-between;
          width: 100%;
          align-items: center;
          height: 56px;
          position: sticky;
          top: 0;
          z-index: 2;
          background: var(
            --ha-panel-toolbar-background,
            var(--primary-background-color)
          );
          padding: 0 16px;
          gap: var(--ha-space-4);
          box-sizing: border-box;
          border-bottom: 1px solid var(--divider-color);
        }
        .filters {
          --mdc-text-field-fill-color: var(--input-fill-color);
          --mdc-text-field-idle-line-color: var(--input-idle-line-color);
          --mdc-shape-small: 4px;
          --text-field-overflow: initial;
          display: flex;
          justify-content: flex-end;
          align-items: center;
          color: var(--primary-text-color);
        }
        .active-filters {
          color: var(--primary-text-color);
          display: flex;
          align-items: center;
          padding: 2px 2px 2px 8px;
          line-height: 1;
          padding-inline-start: 8px;
          padding-inline-end: 2px;
          font-size: var(--ha-font-size-m);
          width: max-content;
          cursor: initial;
          direction: var(--direction);
          height: 32px;
          background-color: var(--ha-color-fill-primary-normal-resting);
          border-radius: var(--ha-border-radius-sm);
        }
        .active-filters ha-button {
          margin-left: 8px;
          margin-inline-start: 8px;
          margin-inline-end: initial;
          direction: var(--direction);
        }
        .badge {
          min-width: 20px;
          min-height: 20px;
          border-radius: var(--ha-border-radius-circle);
          font-weight: var(--ha-font-weight-normal);
          background-color: var(--primary-color);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--text-primary-color);
          position: absolute;
          right: 0px;
          top: 4px;
          font-size: var(--ha-font-size-s);
        }
        .menu-badge-container {
          position: relative;
        }
        .section-header {
          margin: var(--ha-space-6) var(--ha-space-4) 0;
          font-family: var(--ha-font-family-heading);
          font-size: var(--ha-font-size-2xl);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          white-space: normal;
          overflow: visible;
        }
        .section-header-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin: var(--ha-space-6) var(--ha-space-4) 0;
          gap: var(--ha-space-4);
        }
        .section-header-row .section-header {
          margin: 0;
        }
        .visually-hidden {
          position: absolute;
          width: 1px;
          height: 1px;
          margin: -1px;
          padding: 0;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
          border: 0;
        }
        ha-dropdown ha-icon-button {
          color: var(--primary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-integrations-dashboard": HaConfigIntegrationsDashboard;
  }
}
