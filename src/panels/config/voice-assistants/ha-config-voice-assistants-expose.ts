import {
  mdiCloseBoxMultiple,
  mdiCloseCircleOutline,
  mdiPlus,
  mdiPlusBoxMultiple,
} from "@mdi/js";
import type { HassConfig, HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import type { ContextType } from "@lit/context";
import memoize from "memoize-one";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { consume } from "../../../common/decorators/consume";
import {
  consumeLocalize,
  preserveUnchangedEntityStatesRecord,
} from "../../../common/decorators/consume-context-entry";
import { storage } from "../../../common/decorators/storage";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import { computeDomain } from "../../../common/entity/compute_domain";
import type { EntityDomainFilter } from "../../../common/entity/entity_domain_filter";
import {
  generateEntityDomainFilter,
  isEmptyEntityDomainFilter,
} from "../../../common/entity/entity_domain_filter";
import { navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type {
  DataTableColumnContainer,
  DataTableRowData,
  RowClickedEvent,
  SelectionChangedEvent,
} from "../../../components/data-table/ha-data-table";
import "../../../components/ha-button";
import "../../../components/ha-tooltip";
import type { AlexaEntity } from "../../../data/alexa";
import { fetchCloudAlexaEntities } from "../../../data/alexa";
import type { CloudStatus, CloudStatusLoggedIn } from "../../../data/cloud";
import {
  apiContext,
  areasContext,
  configContext,
  devicesContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../../data/context";
import type { ExtEntityRegistryEntry } from "../../../data/entity/entity_registry";
import { getExtendedEntityRegistryEntries } from "../../../data/entity/entity_registry";
import type { ExposeEntitySettings } from "../../../data/expose";
import { exposeEntities, voiceAssistants } from "../../../data/expose";
import type { GoogleEntity } from "../../../data/google_assistant";
import { fetchCloudGoogleEntities } from "../../../data/google_assistant";
import { domainToName } from "../../../data/integration";
import { showConfirmationDialog } from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { HaTabsSubpageDataTable } from "../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  Route,
} from "../../../types";
import { areaGroupActions } from "../areas/area-group-actions";
import {
  getAreaTableColumn,
  getDomainTableColumn,
  getEntityIdTableColumn,
} from "../common/data-table-columns";
import {
  getAssistantsSortableKey,
  getAssistantsTableColumn,
} from "./expose/assistants-table-column";
import { getAvailableAssistants } from "./expose/available-assistants";
import { voiceAssistantTabs } from "./ha-config-voice-assistants";
import { showExposeEntityDialog } from "./show-dialog-expose-entity";
import { showVoiceSettingsDialog } from "./show-dialog-voice-settings";
import { renderAddShortcutTooltip } from "../../../mixins/keyboard-shortcut-mixin";

@customElement("ha-config-voice-assistants-expose")
export class VoiceAssistantsExpose extends LitElement {
  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public exposedEntities?: Record<
    string,
    ExposeEntitySettings
  >;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  _entities!: HomeAssistant["entities"];

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices!: HomeAssistant["devices"];

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: HomeAssistant["areas"];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @state()
  @consume({
    context: statesContext,
    subscribe: true,
    transform: function (this: VoiceAssistantsExpose, states) {
      if (!states) {
        return this._states;
      }
      const cloudStatus = this.cloudStatus?.logged_in
        ? this.cloudStatus
        : undefined;
      const alexaManual =
        cloudStatus?.prefs.alexa_enabled &&
        !isEmptyEntityDomainFilter(cloudStatus.alexa_entities);
      const googleManual =
        cloudStatus?.prefs.google_enabled &&
        !isEmptyEntityDomainFilter(cloudStatus.google_entities);
      const manFilterFuncs =
        cloudStatus && (alexaManual || googleManual)
          ? this._getEntityFilterFuncs(
              cloudStatus.google_entities,
              cloudStatus.alexa_entities
            )
          : undefined;
      const picked: HassEntityStates = {};
      for (const [entityId, stateObj] of Object.entries(states)) {
        if (
          Object.values(this.exposedEntities?.[entityId] ?? {}).some(Boolean) ||
          (alexaManual && manFilterFuncs!.amazon(entityId)) ||
          (googleManual && manFilterFuncs!.google(entityId))
        ) {
          picked[entityId] = stateObj;
        }
      }
      return preserveUnchangedEntityStatesRecord(this._states, picked);
    },
    watch: ["exposedEntities", "cloudStatus"],
  })
  private _states?: HassEntityStates;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _config!: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _extEntities?: Record<string, ExtEntityRegistryEntry>;

  private _tableSettings = new DataTableSettingsController(this, {
    search: "voice-expose-table-search",
    sorting: "voice-expose-table-sort",
    grouping: "voice-expose-table-grouping",
  });

  @state() private _searchParms = new URLSearchParams(window.location.search);

  @state() private _selectedEntities: string[] = [];

  @state() private _supportedEntities?: Record<
    "cloud.google_assistant" | "cloud.alexa" | "conversation",
    string[] | undefined
  >;

  @storage({
    key: "voice-expose-table-collapsed",
    state: false,
    subscribe: false,
  })
  private _activeCollapsed?: string;

  @storage({
    key: "voice-expose-table-column-order",
    state: false,
    subscribe: false,
  })
  private _activeColumnOrder?: string[];

  @storage({
    key: "voice-expose-table-hidden-columns",
    state: false,
    subscribe: false,
  })
  private _activeHiddenColumns?: string[];

  private get _availableAssistants() {
    return getAvailableAssistants(this.cloudStatus, this._config);
  }

  @query("hass-tabs-subpage-data-table", true)
  private _dataTable!: HaTabsSubpageDataTable;

  private _columns = memoize(
    (
      narrow: boolean,
      availableAssistants: string[],
      supportedEntities:
        | Record<
            "cloud.google_assistant" | "cloud.alexa" | "conversation",
            string[] | undefined
          >
        | undefined,
      _language: string,
      localize: LocalizeFunc,
      entitiesToCheck?: any[]
    ): DataTableColumnContainer => ({
      icon: {
        title: "",
        label: localize("ui.panel.config.voice_assistants.expose.headers.icon"),
        type: "icon",
        moveable: false,
        hidden: narrow,
        template: (entry) => html`
          <ha-state-icon
            title=${ifDefined(entry.entity?.state)}
            .stateObj=${entry.entity}
          ></ha-state-icon>
        `,
      },
      name: {
        main: true,
        title: localize("ui.panel.config.voice_assistants.expose.headers.name"),
        sortable: true,
        filterable: true,
        direction: "asc",
        flex: 2,
      },
      area: getAreaTableColumn(localize),
      entity_id: getEntityIdTableColumn(localize, true),
      domain: getDomainTableColumn(localize),
      assistants: getAssistantsTableColumn(
        localize,
        availableAssistants,
        entitiesToCheck,
        supportedEntities,
        true
      ),
      aliases: {
        title: localize(
          "ui.panel.config.voice_assistants.expose.headers.aliases"
        ),
        sortable: true,
        filterable: true,
        template: (entry) => {
          const aliases = entry.aliases.filter(
            (a: string | null) => a !== null
          );
          return aliases.length === 0
            ? "-"
            : aliases.length === 1
              ? aliases[0]
              : localize("ui.panel.config.voice_assistants.expose.aliases", {
                  count: aliases.length,
                });
        },
      },
      remove: {
        title: "",
        label: localize(
          "ui.panel.config.voice_assistants.expose.headers.remove"
        ),
        type: "icon-button",
        hidden: narrow,
        template: () =>
          html`<ha-icon-button
            @click=${this._removeEntity}
            .path=${mdiCloseCircleOutline}
            .label=${localize(
              "ui.panel.config.voice_assistants.expose.headers.remove"
            )}
          ></ha-icon-button>`,
      },
    })
  );

  private _getEntityFilterFuncs = memoize(
    (googleFilter: EntityDomainFilter, alexaFilter: EntityDomainFilter) => ({
      google: generateEntityDomainFilter(
        googleFilter.include_domains,
        googleFilter.include_entities,
        googleFilter.exclude_domains,
        googleFilter.exclude_entities
      ),
      amazon: generateEntityDomainFilter(
        alexaFilter.include_domains,
        alexaFilter.include_entities,
        alexaFilter.exclude_domains,
        alexaFilter.exclude_entities
      ),
    })
  );

  private _filteredEntities = memoize(
    (
      localize: LocalizeFunc,
      formatEntityName: HomeAssistantFormatters["formatEntityName"],
      states: HassEntityStates,
      entities: Record<string, ExtEntityRegistryEntry>,
      exposedEntities: Record<string, ExposeEntitySettings>,
      devices: HomeAssistant["devices"],
      areas: HomeAssistant["areas"],
      cloudStatus: CloudStatus | undefined,
      filters: URLSearchParams
    ) => {
      const googleEnabled =
        cloudStatus?.logged_in === true &&
        cloudStatus.prefs.google_enabled === true;
      const alexaEnabled =
        cloudStatus?.logged_in === true &&
        cloudStatus.prefs.alexa_enabled === true;

      const showAssistants = [...this._availableAssistants];

      const alexaManual =
        alexaEnabled &&
        !isEmptyEntityDomainFilter(
          (this.cloudStatus as CloudStatusLoggedIn).alexa_entities
        );
      const googleManual =
        googleEnabled &&
        !isEmptyEntityDomainFilter(
          (this.cloudStatus as CloudStatusLoggedIn).google_entities
        );

      if (googleManual) {
        showAssistants.splice(
          showAssistants.indexOf("cloud.google_assistant"),
          1
        );
      }

      if (alexaManual) {
        showAssistants.splice(showAssistants.indexOf("cloud.alexa"), 1);
      }

      const result: Record<string, DataTableRowData> = {};

      let filteredEntities = Object.values(states);

      filteredEntities = filteredEntities.filter((entity) =>
        showAssistants.some(
          (assis) => exposedEntities?.[entity.entity_id]?.[assis]
        )
      );

      let filteredAssistants: string[];

      filters.forEach((value, key) => {
        if (key === "assistants") {
          filteredAssistants = value.split(",");
          filteredEntities = filteredEntities.filter((entity) =>
            filteredAssistants.some(
              (assis) =>
                !(assis === "cloud.alexa" && alexaManual) &&
                !(assis === "cloud.google_assistant" && googleManual) &&
                exposedEntities?.[entity.entity_id]?.[assis]
            )
          );
        }
      });

      for (const entityState of filteredEntities) {
        const entry: ExtEntityRegistryEntry | undefined =
          entities[entityState.entity_id];
        const areaId =
          entry?.area_id ??
          (entry?.device_id ? devices[entry.device_id!]?.area_id : undefined);
        const area = areaId ? areas[areaId] : undefined;
        const _assistants = Object.keys(
          exposedEntities?.[entityState.entity_id] ?? {}
        ).filter(
          (key) =>
            showAssistants.includes(key) &&
            exposedEntities?.[entityState.entity_id]?.[key]
        );
        result[entityState.entity_id] = {
          entity_id: entityState.entity_id,
          entity: entityState,
          name:
            formatEntityName(entityState) ||
            localize("ui.panel.config.entities.picker.unnamed_entity"),
          domain: domainToName(localize, computeDomain(entityState.entity_id)),
          area: area ? area.name : undefined,
          assistants: _assistants,
          assistants_sortable_key: getAssistantsSortableKey(_assistants),
          aliases: entry?.aliases || [],
        };
      }

      if (alexaManual || googleManual) {
        const manFilterFuncs = this._getEntityFilterFuncs(
          (this.cloudStatus as CloudStatusLoggedIn).google_entities,
          (this.cloudStatus as CloudStatusLoggedIn).alexa_entities
        );
        Object.keys(states).forEach((entityId) => {
          const assistants: string[] = [];
          if (alexaManual && manFilterFuncs.amazon(entityId)) {
            assistants.push("cloud.alexa");
          }
          if (googleManual && manFilterFuncs.google(entityId)) {
            assistants.push("cloud.google_assistant");
          }
          if (!assistants.length) {
            return;
          }
          if (entityId in result) {
            result[entityId].assistants.push(...assistants);
            result[entityId].manAssistants = assistants;
          } else if (
            !filteredAssistants ||
            filteredAssistants.some((ass) => assistants.includes(ass))
          ) {
            const entityState = states[entityId];
            const entry: ExtEntityRegistryEntry | undefined =
              entities[entityId];
            const areaId =
              entry?.area_id ??
              (entry?.device_id
                ? devices[entry.device_id!]?.area_id
                : undefined);
            const area = areaId ? areas[areaId] : undefined;
            result[entityId] = {
              entity_id: entityState.entity_id,
              entity: entityState,
              name: formatEntityName(entityState),
              area: area ? area.name : undefined,
              assistants: [
                ...(exposedEntities
                  ? Object.keys(
                      exposedEntities?.[entityState.entity_id] ?? {}
                    ).filter(
                      (key) =>
                        showAssistants.includes(key) &&
                        exposedEntities?.[entityState.entity_id]?.[key]
                    )
                  : []),
                ...assistants,
              ],
              manAssistants: assistants,
              aliases: entry?.aliases || [],
            };
          }
          if (result[entityId]) {
            result[entityId].assistants_sortable_key = getAssistantsSortableKey(
              result[entityId].assistants
            );
          }
        });
      }
      return Object.values(result);
    }
  );

  public connectedCallback() {
    super.connectedCallback();
    window.addEventListener("location-changed", this._locationChanged);
    window.addEventListener("popstate", this._popState);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("location-changed", this._locationChanged);
    window.removeEventListener("popstate", this._popState);
  }

  private _locationChanged = () => {
    if (window.location.search.substring(1) !== this._searchParms.toString()) {
      this._searchParms = new URLSearchParams(window.location.search);
    }
  };

  private _popState = () => {
    if (window.location.search.substring(1) !== this._searchParms.toString()) {
      this._searchParms = new URLSearchParams(window.location.search);
    }
  };

  private async _fetchEntities() {
    const entries = await getExtendedEntityRegistryEntries(
      this._api.callWS,
      Object.keys(this._entities)
    );
    this._extEntities = Object.fromEntries(
      Object.entries(entries).filter(
        (entry): entry is [string, ExtEntityRegistryEntry] => entry[1] !== null
      )
    );
    this._fetchSupportedEntities();
  }

  private async _fetchSupportedEntities() {
    let alexaEntitiesProm: Promise<AlexaEntity[]> | undefined;
    let googleEntitiesProm: Promise<GoogleEntity[]> | undefined;
    if (this.cloudStatus?.logged_in && this.cloudStatus.prefs.alexa_enabled) {
      alexaEntitiesProm = fetchCloudAlexaEntities(this._api.callWS);
    }
    if (this.cloudStatus?.logged_in && this.cloudStatus.prefs.google_enabled) {
      googleEntitiesProm = fetchCloudGoogleEntities(this._api.callWS);
    }
    const [alexaEntities, googleEntities] = await Promise.all([
      alexaEntitiesProm,
      googleEntitiesProm,
    ]);
    this._supportedEntities = {
      "cloud.alexa": alexaEntities?.map((entity) => entity.entity_id),
      "cloud.google_assistant": googleEntities?.map(
        (entity) => entity.entity_id
      ),
      // TODO add supported entity for assist
      conversation: undefined,
    };
  }

  public willUpdate(changedProperties: PropertyValues): void {
    if (changedProperties.has("_entities")) {
      this._fetchEntities();
      return;
    }
    if (
      changedProperties.has("_config") &&
      this._config?.state === "RUNNING" &&
      changedProperties.get("_config")?.state !== this._config.state
    ) {
      this._fetchSupportedEntities();
    }
  }

  protected render() {
    if (!this._states || !this.exposedEntities || !this._extEntities) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }

    const filteredEntities = this._filteredEntities(
      this._i18n.localize,
      this._formatEntityName,
      this._states,
      this._extEntities,
      this.exposedEntities,
      this._devices,
      this._areas,
      this.cloudStatus,
      this._searchParms
    );

    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        back-path="/config"
        .route=${this.route}
        .tabs=${voiceAssistantTabs}
        .columns=${this._columns(
          this.narrow,
          this._availableAssistants,
          this._supportedEntities,
          this._i18n.language,
          this._i18n.localize,
          filteredEntities
        )}
        .data=${filteredEntities}
        .searchLabel=${this._i18n.localize(
          "ui.panel.config.entities.picker.search",
          {
            number: filteredEntities.length,
          }
        )}
        .filter=${this._tableSettings.search}
        selectable
        .selected=${this._selectedEntities.length}
        clickable
        .initialSorting=${this._tableSettings.sorting}
        .initialGroupColumn=${this._tableSettings.grouping}
        .renderGroupActions=${this._groupActions(
          this._tableSettings.grouping,
          this._areas
        )}
        .initialCollapsedGroups=${this._activeCollapsed}
        .columnOrder=${this._activeColumnOrder}
        .hiddenColumns=${this._activeHiddenColumns}
        @columns-changed=${this._handleColumnsChanged}
        @sorting-changed=${this._tableSettings.sortingChanged}
        @selection-changed=${this._handleSelectionChanged}
        @grouping-changed=${this._tableSettings.groupingChanged}
        @collapsed-changed=${this._handleCollapseChanged}
        @clear-filter=${this._clearFilter}
        @search-changed=${this._tableSettings.searchChanged}
        sync-url
        @row-click=${this._openEditEntry}
        id="entity_id"
        has-fab
      >
        ${
          this._selectedEntities.length
            ? html`
                <div class="header-btns" slot="selection-bar">
                  ${
                    !this.narrow
                      ? html`
                          <ha-button
                            appearance="plain"
                            size="s"
                            @click=${this._exposeSelected}
                            >${this._i18n.localize(
                              "ui.panel.config.voice_assistants.expose.expose"
                            )}</ha-button
                          >
                          <ha-button
                            appearance="plain"
                            size="s"
                            @click=${this._unexposeSelected}
                            >${this._i18n.localize(
                              "ui.panel.config.voice_assistants.expose.unexpose"
                            )}</ha-button
                          >
                        `
                      : html`
                          <ha-icon-button
                            id="expose-button"
                            @click=${this._exposeSelected}
                            .path=${mdiPlusBoxMultiple}
                            .label=${this._i18n.localize(
                              "ui.panel.config.voice_assistants.expose.expose"
                            )}
                          ></ha-icon-button>
                          <ha-tooltip for="expose-button" placement="left">
                            ${this._i18n.localize(
                              "ui.panel.config.voice_assistants.expose.expose"
                            )}
                          </ha-tooltip>
                          <ha-tooltip for="unexpose-button" placement="left">
                            ${this._i18n.localize(
                              "ui.panel.config.voice_assistants.expose.unexpose"
                            )}
                          </ha-tooltip>
                          <ha-icon-button
                            id="unexpose-button"
                            @click=${this._unexposeSelected}
                            .path=${mdiCloseBoxMultiple}
                            .label=${this._i18n.localize(
                              "ui.panel.config.voice_assistants.expose.unexpose"
                            )}
                          ></ha-icon-button>
                        `
                  }
                </div>
              `
            : ""
        }
        <ha-button slot="fab" id="fab" size="l" @click=${this._addEntry}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.voice_assistants.expose.add")}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-tabs-subpage-data-table>
    `;
  }

  private _addEntry() {
    const assistants = this._searchParms.has("assistants")
      ? this._searchParms.get("assistants")!.split(",")
      : this._availableAssistants;
    showExposeEntityDialog(this, {
      filterAssistants: assistants,
      exposedEntities: this.exposedEntities!,
      exposeEntities: (entities) => {
        exposeEntities(this._api.callWS, assistants, entities, true).then(() =>
          fireEvent(this, "exposed-entities-changed")
        );
      },
    });
  }

  private _handleSelectionChanged(
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void {
    this._selectedEntities = ev.detail.value;
  }

  private _removeEntity = (ev) => {
    ev.stopPropagation();
    const entityId = ev.currentTarget.closest(".mdc-data-table__row").rowId;
    const assistants = this._searchParms.has("assistants")
      ? this._searchParms.get("assistants")!.split(",")
      : this._availableAssistants;
    exposeEntities(this._api.callWS, assistants, [entityId], false).then(() =>
      fireEvent(this, "exposed-entities-changed")
    );
  };

  private _unexposeSelected() {
    const assistants = this._searchParms.has("assistants")
      ? this._searchParms.get("assistants")!.split(",")
      : this._availableAssistants;
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.voice_assistants.expose.unexpose_confirm_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.voice_assistants.expose.unexpose_confirm_text",
        {
          assistants: assistants
            .map((ass) => voiceAssistants[ass].name)
            .join(", "),
          entities: this._selectedEntities.length,
        }
      ),
      confirmText: this._i18n.localize(
        "ui.panel.config.voice_assistants.expose.unexpose"
      ),
      dismissText: this._i18n.localize("ui.common.cancel"),
      confirm: () => {
        exposeEntities(
          this._api.callWS,
          assistants,
          this._selectedEntities,
          false
        ).then(() => fireEvent(this, "exposed-entities-changed"));
        this._clearSelection();
      },
    });
  }

  private _exposeSelected() {
    const assistants = this._searchParms.has("assistants")
      ? this._searchParms.get("assistants")!.split(",")
      : this._availableAssistants;
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.voice_assistants.expose.expose_confirm_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.voice_assistants.expose.expose_confirm_text",
        {
          assistants: assistants
            .map((ass) => voiceAssistants[ass].name)
            .join(", "),
          entities: this._selectedEntities.length,
        }
      ),
      confirmText: this._i18n.localize(
        "ui.panel.config.voice_assistants.expose.expose"
      ),
      dismissText: this._i18n.localize("ui.common.cancel"),
      confirm: () => {
        exposeEntities(
          this._api.callWS,
          assistants,
          this._selectedEntities,
          true
        ).then(() => fireEvent(this, "exposed-entities-changed"));
        this._clearSelection();
      },
    });
  }

  private _clearSelection() {
    this._dataTable.clearSelection();
  }

  private _openEditEntry(ev: CustomEvent): void {
    const entityId = (ev.detail as RowClickedEvent).id;
    showVoiceSettingsDialog(this, {
      entityId,
      exposed: this.exposedEntities![entityId],
      extEntityReg: this._extEntities?.[entityId],
      exposedEntitiesChanged: () => {
        fireEvent(this, "exposed-entities-changed");
      },
      entityEntryUpdated: (entry) => {
        this._extEntities = { ...this._extEntities, [entityId]: entry };
      },
    });
  }

  private _clearFilter() {
    navigate(window.location.pathname, { replace: true });
  }

  private _groupActions = memoize(areaGroupActions);

  private _handleCollapseChanged(ev: CustomEvent) {
    this._activeCollapsed = ev.detail.value;
  }

  private _handleColumnsChanged(ev: CustomEvent) {
    this._activeColumnOrder = ev.detail.columnOrder;
    this._activeHiddenColumns = ev.detail.hiddenColumns;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        hass-loading-screen {
          --app-header-background-color: var(--sidebar-background-color);
          --app-header-text-color: var(--sidebar-text-color);
        }
        .table-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          height: 56px;
          background-color: var(--mdc-text-field-fill-color, whitesmoke);
          border-bottom: 1px solid
            var(--mdc-text-field-idle-line-color, rgba(0, 0, 0, 0.42));
          box-sizing: border-box;
        }
        .header-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          color: var(--secondary-text-color);
          position: relative;
          top: -4px;
        }
        .selected-txt {
          font-weight: var(--ha-font-weight-bold);
          padding-left: var(--ha-space-4);
          padding-inline-start: var(--ha-space-4);
          direction: var(--direction);
        }
        .table-header .selected-txt {
          margin-top: 20px;
        }
        .header-toolbar .selected-txt {
          font-size: var(--ha-font-size-l);
        }
        .header-toolbar .header-btns {
          margin-right: calc(var(--ha-space-3) * -1);
          margin-inline-end: calc(var(--ha-space-3) * -1);
          direction: var(--direction);
        }
        .header-btns {
          display: flex;
        }
        .header-btns > ha-button,
        .header-btns > ha-icon-button {
          margin: var(--ha-space-2);
        }
        .clear {
          color: var(--primary-color);
          padding-left: var(--ha-space-2);
          padding-inline-start: var(--ha-space-2);
          text-transform: uppercase;
          direction: var(--direction);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-voice-assistants-expose": VoiceAssistantsExpose;
  }
}
