import type { ContextType } from "@lit/context";
import "@home-assistant/webawesome/dist/components/divider/divider";
import { ResizeController } from "@lit-labs/observers/resize-controller";
import {
  mdiAlertCircle,
  mdiCancel,
  mdiCog,
  mdiContentDuplicate,
  mdiDelete,
  mdiDotsVertical,
  mdiDownload,
  mdiMenuDown,
  mdiPlus,
  mdiProgressHelper,
  mdiTag,
  mdiTextureBox,
  mdiTrashCan,
} from "@mdi/js";
import type {
  Connection,
  HassEntityState,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { QueryParamsController } from "../../../common/controllers/query-params-controller";
import { consume } from "../../../common/decorators/consume";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { storage } from "../../../common/decorators/storage";
import {
  fireEvent,
  type HASSDomCurrentTargetEvent,
  type HASSDomEvent,
} from "../../../common/dom/fire_event";
import { mainWindow } from "../../../common/dom/get_main_window";
import { computeAreaName } from "../../../common/entity/compute_area_name";
import { computeStateDomain } from "../../../common/entity/compute_state_domain";
import { navigate, replaceCurrentUrl } from "../../../common/navigate";
import { currentPath } from "../../../common/url/current-path";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../common/translations/localize";
import {
  helpersFilterQueryParamConfig,
  helpersFilterQueryParams,
  helpersFilterQueryString,
  helpersLinkFromUrl,
} from "../../../common/url/helpers-query-params";
import { debounce } from "../../../common/util/debounce";
import {
  hasRejectedItems,
  rejectedItems,
} from "../../../common/util/promise-all-settled-results";
import type {
  DataTableColumnContainer,
  RowClickedEvent,
  SelectionChangedEvent,
} from "../../../components/data-table/ha-data-table";
import "../../../components/data-table/ha-data-table-labels";
import "../../../components/chips/ha-assist-chip";
import "../../../components/ha-button";
import "../../../components/ha-dropdown";
import type {
  HaDropdown,
  HaDropdownSelectEvent,
} from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-filter-categories";
import "../../../components/ha-filter-devices";
import "../../../components/ha-filter-floor-areas";
import "../../../components/ha-filter-labels";
import "../../../components/ha-filter-voice-assistants";
import "../../../components/ha-icon";
import "../../../components/ha-icon-button";
import type { HaIconButton } from "../../../components/ha-icon-button";
import "../../../components/ha-label";
import "../../../components/ha-entity-id-icon";
import "../../../components/ha-svg-icon";
import { createAreaRegistryEntry } from "../../../data/area/area_registry";
import { getSignedPath } from "../../../data/auth";
import type { CategoryRegistryEntry } from "../../../data/category_registry";
import {
  createCategoryRegistryEntry,
  subscribeCategoryRegistry,
} from "../../../data/category_registry";
import type { CloudStatus } from "../../../data/cloud";
import type { ConfigEntry } from "../../../data/config_entries";
import {
  ERROR_STATES,
  deleteConfigEntry,
  subscribeConfigEntries,
} from "../../../data/config_entries";
import { getConfigFlowHandlers } from "../../../data/config_flow";
import {
  apiContext,
  configContext,
  connectionContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  labelsContext,
  registriesContext,
  statesContext,
  uiContext,
} from "../../../data/context";
import type {
  DataTableFiltersItems,
  DataTableFiltersValue,
  DataTableFiltersValues,
} from "../../../data/data_table_filters";
import {
  countActiveFilters,
  filtersMatchUnassignedItem,
  hasFilterSelection,
  listFilterValue,
  matchesListFilter,
} from "../../../data/data_table_filters";
import {
  fetchDiagnosticHandlers,
  getConfigEntryDiagnosticsDownloadUrl,
} from "../../../data/diagnostics";
import type {
  EntityRegistryEntry,
  UpdateEntityRegistryEntryResult,
} from "../../../data/entity/entity_registry";
import {
  entityRegistryByEntityId,
  updateEntityRegistryEntry,
} from "../../../data/entity/entity_registry";
import { fetchEntitySourcesWithCache } from "../../../data/entity/entity_sources";
import { getEntityVoiceAssistantsIds } from "../../../data/expose";
import { HELPERS_CRUD } from "../../../data/helpers_crud";
import type { IntegrationManifest } from "../../../data/integration";
import {
  domainToName,
  fetchIntegrationManifest,
  fetchIntegrationManifests,
} from "../../../data/integration";
import type { LabelRegistryEntry } from "../../../data/label/label_registry";
import { createLabelRegistryEntry } from "../../../data/label/label_registry";
import { showConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-config-flow";
import { showOptionsFlowDialog } from "../../../dialogs/config-flow/show-dialog-options-flow";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import { showMoreInfoDialog } from "../../../dialogs/more-info/show-ha-more-info-dialog";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { HaTabsSubpageDataTable } from "../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistant, HomeAssistantUI, Route } from "../../../types";
import { fileDownload } from "../../../util/file_download";
import { areaGroupActions } from "../areas/area-group-actions";
import { showAreaRegistryDetailDialog } from "../areas/show-dialog-area-registry-detail";
import { showAssignCategoryDialog } from "../category/show-dialog-assign-category";
import { categoryGroupActions } from "../category/category-group-actions";
import { showCategoryRegistryDetailDialog } from "../category/show-dialog-category-registry-detail";
import {
  getAreaTableColumn,
  getCategoryTableColumn,
  getEditableTableColumn,
  getEntityIdTableColumn,
  getLabelsTableColumn,
} from "../common/data-table-columns";
import { configSections } from "../config-sections";
import { renderConfigEntryError } from "../integrations/render-config-entry-error";
import "../integrations/ha-integration-overflow-menu";
import { showLabelDetailDialog } from "../labels/show-dialog-label-detail";
import {
  getAssistantsSortableKey,
  getAssistantsTableColumn,
} from "../voice-assistants/expose/assistants-table-column";
import { getAvailableAssistants } from "../voice-assistants/expose/available-assistants";
import { isHelperDomain, type HelperDomain } from "./const";
import { showHelperDetailDialog } from "./show-dialog-helper-detail";
import { computeDomain } from "../../../common/entity/compute_domain";

function equalHelperEntity(
  a: HassEntityState,
  b: HassEntityState,
  formatEntityName: HomeAssistant["formatEntityName"]
): boolean {
  return (
    a === b ||
    (a.entity_id === b.entity_id &&
      formatEntityName(a) === formatEntityName(b) &&
      a.attributes?.editable === b.attributes?.editable)
  );
}

interface HelperItem {
  id: string;
  name: string;
  icon?: string;
  entity_id: string;
  editable?: boolean;
  type: string;
  configEntry?: ConfigEntry;
  entity?: HassEntityState;
  category: string | undefined;
  area?: string;
  label_entries: LabelRegistryEntry[];
  labels: string[]; // search only
  assistants: string[];
  assistants_sortable_key: string | undefined;
  disabled?: boolean;
}

const getConfigEntry = (
  entityEntries: Record<string, EntityRegistryEntry>,
  configEntries: Record<string, ConfigEntry>,
  entityId: string
) => {
  const configEntryId = entityEntries![entityId]?.config_entry_id;
  return configEntryId ? configEntries![configEntryId] : undefined;
};

@customElement("ha-config-helpers")
export class HaConfigHelpers extends LitElement {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _hassConfig!: HomeAssistant["config"];

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: (value) => value?.formatEntityName,
  })
  private _formatEntityName!: HomeAssistant["formatEntityName"];

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: (value) => value?.dockedSidebar,
  })
  private _dockedSidebar?: HomeAssistantUI["dockedSidebar"];

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  private _unsubs?: (UnsubscribeFunc | Promise<UnsubscribeFunc>)[];

  private _subscribedConnection?: Connection;

  private _tableSettings = new DataTableSettingsController(
    this,
    {
      search: "helpers-table-search",
      sorting: "helpers-table-sort",
      grouping: "helpers-table-grouping",
    },
    { defaultGrouping: "category" }
  );

  @storage({
    key: "helpers-table-collapsed",
    state: false,
    subscribe: false,
  })
  private _activeCollapsed?: string;

  @storage({
    key: "helpers-table-column-order",
    state: false,
    subscribe: false,
  })
  private _activeColumnOrder?: string[];

  @storage({
    key: "helpers-table-hidden-columns",
    state: false,
    subscribe: false,
  })
  private _activeHiddenColumns?: string[];

  @state() private _helperEntities?: HassEntityState[];

  @state() private _disabledEntityEntries?: EntityRegistryEntry[];

  @state() private _configEntries?: Record<string, ConfigEntry>;

  @state() private _entitySource?: Record<string, string>;

  @query("#overflow-menu") private _overflowMenu?: HaDropdown;

  @state() private _overflowHelper?: HelperItem;

  private _openingOverflow = false;

  @state() private _selected: string[] = [];

  @state() private _activeFilters?: string[];

  @state() private _helperManifests?: Record<string, IntegrationManifest>;

  @state() private _diagnosticHandlers?: Record<string, boolean>;

  @state()
  private _filters: DataTableFiltersValues = {};

  @storage({
    storage: "sessionStorage",
    key: "helpers-table-filters",
    state: false,
    subscribe: false,
  })
  private _storageFilters: DataTableFiltersValues = {};

  @state() private _filteredItems: DataTableFiltersItems = {};

  @state() private _expandedFilter?: string;

  @state()
  _categories!: CategoryRegistryEntry[];

  @consume({ context: labelsContext, subscribe: true })
  @state()
  _labels?: LabelRegistryEntry[];

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityReg?: EntityRegistryEntry[];

  @state() private _filteredHelperEntityIds?: string[] | null;

  // Not cached, the table only renders once the helpers have loaded
  @query("hass-tabs-subpage-data-table")
  private _dataTable?: HaTabsSubpageDataTable;

  private _sizeController = new ResizeController(this, {
    callback: (entries) => entries[0]?.contentRect.width,
  });

  // The filters are kept in the URL by the page, the search, sorting and
  // grouping by the table
  private _filterParams = new QueryParamsController(
    this,
    helpersFilterQueryParamConfig,
    {
      enabled: () => true,
      navigated: () => this._applyLink(),
    }
  );

  private get _availableAssistants() {
    return getAvailableAssistants(this.cloudStatus, this._hassConfig);
  }

  private _debouncedFetchEntitySources = debounce(
    () => this._fetchEntitySources(),
    500,
    false
  );

  private _subscribe() {
    if (this._connection === this._subscribedConnection) {
      return;
    }
    this._unsubscribe();
    if (!this._connection || !this.isConnected) {
      return;
    }
    this._subscribedConnection = this._connection;
    this._unsubs = [
      subscribeConfigEntries(
        this._connection,
        async (messages) => {
          const newEntries = this._configEntries
            ? { ...this._configEntries }
            : {};
          messages.forEach((message) => {
            if (message.type === null || message.type === "added") {
              newEntries[message.entry.entry_id] = message.entry;
            } else if (message.type === "removed") {
              delete newEntries[message.entry.entry_id];
            } else if (message.type === "updated") {
              newEntries[message.entry.entry_id] = message.entry;
            }
            if (
              this._entitySource &&
              this._configEntries &&
              message.entry.state === "loaded" &&
              this._configEntries[message.entry.entry_id]?.state !== "loaded"
            ) {
              this._debouncedFetchEntitySources();
            }
          });
          this._configEntries = newEntries;
        },
        { type: ["helper"] }
      ),
      subscribeCategoryRegistry(this._connection, "helpers", (categories) => {
        this._categories = categories;
      }),
    ];
  }

  private _unsubscribe() {
    this._unsubs?.forEach((unsub) =>
      unsub instanceof Promise
        ? unsub.then((unsubFunc) => unsubFunc())
        : unsub()
    );
    this._unsubs = undefined;
    this._subscribedConnection = undefined;
  }

  private _columns = memoizeOne(
    (
      localize: LocalizeFunc,
      entitiesToCheck?: any[]
    ): DataTableColumnContainer<HelperItem> => ({
      icon: {
        title: "",
        label: localize("ui.panel.config.helpers.picker.headers.icon"),
        type: "icon",
        showNarrow: true,
        moveable: false,
        template: (helper) =>
          helper.entity
            ? html`<ha-entity-id-icon
                .entityId=${helper.entity_id}
                state-title
              ></ha-entity-id-icon>`
            : html`<ha-svg-icon
                .path=${helper.icon}
                role="img"
                aria-label=${
                  !helper.configEntry
                    ? localize(
                        "ui.panel.config.entities.picker.status.disabled"
                      )
                    : helper.configEntry.state === "loaded"
                      ? localize(
                          "ui.panel.config.entities.picker.status.unavailable"
                        )
                      : localize(
                          `ui.panel.config.integrations.config_entry.state.${helper.configEntry.state}`
                        )
                }
                style="color: var(--error-color)"
              ></ha-svg-icon>`,
      },
      name: {
        title: localize("ui.panel.config.helpers.picker.headers.name"),
        main: true,
        sortable: true,
        filterable: true,
        flex: 2,
        direction: "asc",
        extraTemplate: (helper) =>
          helper.label_entries.length
            ? html`
                <ha-data-table-labels
                  .labels=${helper.label_entries}
                ></ha-data-table-labels>
              `
            : nothing,
      },
      entity_id: getEntityIdTableColumn(localize),
      category: getCategoryTableColumn(localize),
      area: getAreaTableColumn(localize),
      labels: getLabelsTableColumn(),
      localized_type: {
        title: localize("ui.panel.config.helpers.picker.headers.type"),
        sortable: true,
        filterable: true,
        groupable: true,
        urlName: "type",
      },
      editable: getEditableTableColumn(
        localize,
        localize("ui.panel.config.entities.picker.status.unmanageable")
      ),
      actions: {
        lastFixed: true,
        title: "",
        label: localize("ui.panel.config.generic.headers.actions"),
        type: "overflow-menu",
        showNarrow: true,
        template: (helper) => html`
          <ha-icon-button
            .helper=${helper}
            .label=${localize("ui.common.overflow_menu_for", { name: helper.name })}
            .path=${mdiDotsVertical}
            @click=${this._toggleOverflowMenu}
          ></ha-icon-button>
        `,
      },
      assistants: getAssistantsTableColumn(
        localize,
        this._availableAssistants,
        entitiesToCheck
      ),
    })
  );

  private _helperEntityIds = memoizeOne(
    (
      entityReg: EntityRegistryEntry[],
      entitySource: Record<string, string>,
      helperManifests: Record<string, IntegrationManifest>
    ) => {
      const entityIds = new Set<string>();
      //Entity registry entities have their source in the registry.
      for (const entry of entityReg) {
        if (entry.platform in helperManifests) {
          entityIds.add(entry.entity_id);
        }
      }

      //Entities without registry get their source from fetchEntitySources
      for (const entityId of Object.keys(entitySource)) {
        entityIds.add(entityId);
      }

      return entityIds;
    }
  );

  private _getItems = memoizeOne(
    (
      localize: LocalizeFunc,
      stateItems: HassEntityState[],
      formatEntityName: HomeAssistant["formatEntityName"],
      disabledEntries: EntityRegistryEntry[],
      configEntries: Record<string, ConfigEntry>,
      entityReg: EntityRegistryEntry[],
      devices: HomeAssistant["devices"],
      areas: HomeAssistant["areas"],
      categoryReg?: CategoryRegistryEntry[],
      labelReg?: LabelRegistryEntry[],
      filteredStateItems?: string[] | null,
      includeUnassigned = true
    ): HelperItem[] => {
      if (filteredStateItems === null) {
        return [];
      }

      const configEntriesCopy = { ...configEntries };

      const states = stateItems.map((entityState) => {
        const configEntry = getConfigEntry(
          entityRegistryByEntityId(entityReg),
          configEntries,
          entityState.entity_id
        );

        if (configEntry) {
          delete configEntriesCopy[configEntry!.entry_id];
        }

        return {
          id: entityState.entity_id,
          name: formatEntityName(entityState),
          entity_id: entityState.entity_id,
          editable:
            configEntry !== undefined || entityState.attributes.editable,
          type: configEntry
            ? configEntry.domain
            : entityRegistryByEntityId(entityReg)[entityState.entity_id]
                ?.platform ||
              this._entitySource![entityState.entity_id] ||
              computeDomain(entityState.entity_id),
          configEntry,
          entity: entityState,
        };
      });

      const entries = Object.values(configEntriesCopy)
        .map((configEntry) => {
          const entityEntry = entityReg.find(
            (entry) => entry.config_entry_id === configEntry.entry_id
          );
          return {
            id: configEntry.entry_id,
            entity_id: "",
            icon:
              configEntry.state === "setup_in_progress"
                ? mdiProgressHelper
                : mdiAlertCircle,
            name: configEntry.title || "",
            editable: true,
            type: configEntry.domain,
            configEntry,
            entity: undefined,
            selectable: false,
            disabled: !!entityEntry?.disabled_by,
          };
        })
        .filter((e) => !e.disabled);

      const disabledItems = (disabledEntries || []).map((e) => ({
        id: e.entity_id,
        entity_id: e.entity_id,
        icon: mdiCancel,
        name: e.name || e.original_name || e.entity_id,
        editable: true,
        type: e.platform,
        configEntry: undefined,
        entity: undefined,
        selectable: true,
        disabled: true,
      }));

      return [...states, ...entries, ...disabledItems]
        .filter((item) => {
          if (!filteredStateItems) {
            return true;
          }
          // A config entry that has no entity yet has nothing assigned
          return item.entity_id
            ? filteredStateItems.includes(item.entity_id)
            : includeUnassigned;
        })
        .map((item) => {
          const entityRegEntry =
            entityRegistryByEntityId(entityReg)[item.entity_id];
          const labels = labelReg && entityRegEntry?.labels;
          const label_entries = (labels || [])
            .map((lbl) => labelReg!.find((label) => label.label_id === lbl))
            .filter((lbl): lbl is LabelRegistryEntry => lbl !== undefined);
          const category = entityRegEntry?.categories.helpers;
          const deviceId = entityRegEntry?.device_id;
          const areaId =
            entityRegEntry?.area_id || devices?.[deviceId!]?.area_id;
          const area =
            areaId && areas?.[areaId]
              ? computeAreaName(areas[areaId])
              : undefined;
          const assistants = getEntityVoiceAssistantsIds(
            entityReg,
            item.entity_id
          );
          return {
            ...item,
            localized_type:
              domainToName(localize, item.type) ||
              localize(
                `ui.panel.config.helpers.types.${item.type}` as LocalizeKeys
              ) ||
              item.type,
            label_entries,
            labels: label_entries.map((lbl) => lbl.name),
            category: category
              ? categoryReg?.find((cat) => cat.category_id === category)?.name
              : undefined,
            area,
            assistants,
            assistants_sortable_key: getAssistantsSortableKey(assistants),
          };
        });
    }
  );

  private _labelsForEntity(entityId: string): string[] {
    return (
      this._registries.entities?.[entityId]?.labels ||
      entityRegistryByEntityId(this._entityReg || [])[entityId]?.labels ||
      []
    );
  }

  private _toggleOverflowMenu = (
    ev: HASSDomCurrentTargetEvent<HaIconButton & { helper: HelperItem }>
  ) => {
    if (!this._overflowMenu) {
      return;
    }

    if (this._overflowMenu.anchorElement === ev.currentTarget) {
      this._overflowMenu.anchorElement = undefined;
      return;
    }
    this._openingOverflow = true;
    this._overflowMenu.anchorElement = ev.currentTarget;
    this._overflowHelper = ev.currentTarget.helper;
    this._overflowMenu.open = true;
  };

  private _overflowMenuOpened = () => {
    this._openingOverflow = false;
  };

  private _overflowMenuClosed = () => {
    // changing the anchorElement triggers a close event, ignore it
    if (this._openingOverflow || !this._overflowMenu) {
      return;
    }

    this._overflowMenu.anchorElement = undefined;
    this._overflowHelper = undefined;
  };

  private _handleOverflowAction = (ev: HaDropdownSelectEvent) => {
    const helper = this._overflowHelper;
    if (!helper) {
      return;
    }
    switch (ev.detail.item.value) {
      case "error":
        this._showError(helper);
        break;
      case "settings":
        this._openSettings(helper);
        break;
      case "edit_category":
        this._editCategory(helper);
        break;
      case "delete_entry":
        this._deleteEntry(helper);
        break;
      case "diagnostics":
        this._downloadDiagnostics(helper);
        break;
      case "duplicate":
        this._duplicateHelper(helper);
        break;
      case "delete":
        this._deleteHelper(helper);
        break;
    }
  };

  protected render(): TemplateResult {
    if (
      this._helperEntities === undefined ||
      this._entityReg === undefined ||
      this._configEntries === undefined
    ) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }

    const areasInOverflow =
      (this._sizeController.value && this._sizeController.value < 900) ||
      (!this._sizeController.value && this._dockedSidebar === "docked");

    const labelsInOverflow =
      areasInOverflow &&
      (!this._sizeController.value || this._sizeController.value < 700);
    const helpers = this._getItems(
      this._i18n.localize,
      this._helperEntities,
      this._formatEntityName,
      this._disabledEntityEntries || [],
      this._configEntries,
      this._entityReg,
      this._registries.devices,
      this._registries.areas,
      this._categories,
      this._labels,
      this._filteredHelperEntityIds,
      filtersMatchUnassignedItem(this._filters)
    );
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        back-path="/config"
        .route=${this.route}
        .tabs=${configSections.devices}
        .searchLabel=${this._i18n.localize(
          "ui.panel.config.helpers.picker.search",
          { number: helpers.length }
        )}
        selectable
        .selected=${this._selected.length}
        @selection-changed=${this._handleSelectionChanged}
        has-filters
        .filters=${countActiveFilters(Object.values(this._filters))}
        .columns=${this._columns(this._i18n.localize, helpers)}
        .data=${helpers}
        .initialGroupColumn=${this._tableSettings.grouping}
        .renderGroupActions=${
          this._groupActions(
            "helpers",
            this._categories,
            this._tableSettings.grouping,
            this._categoryDeleted
          ) ??
          this._areaGroupActions(
            this._tableSettings.grouping,
            this._registries.areas
          )
        }
        .initialCollapsedGroups=${this._activeCollapsed}
        .initialSorting=${this._tableSettings.sorting}
        .columnOrder=${this._activeColumnOrder}
        .hiddenColumns=${this._activeHiddenColumns}
        @columns-changed=${this._handleColumnsChanged}
        @sorting-changed=${this._tableSettings.sortingChanged}
        @grouping-changed=${this._tableSettings.groupingChanged}
        @collapsed-changed=${this._handleCollapseChanged}
        .activeFilters=${this._activeFilters}
        @clear-filter=${this._clearFilter}
        @row-click=${this._openEditDialog}
        sync-url
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        has-fab
        clickable
        .noDataText=${this._i18n.localize(
          "ui.panel.config.helpers.picker.no_helpers"
        )}
        class=${this.narrow ? "narrow" : ""}
      >
        <ha-filter-floor-areas
          .type=${"entity"}
          include-disabled-entities
          .value=${this._filters["ha-filter-floor-areas"]}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-floor-areas"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-floor-areas>
        <ha-filter-devices
          .type=${"entity"}
          include-disabled-entities
          .value=${this._filters["ha-filter-devices"]}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-devices"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-devices>
        <ha-filter-labels
          .value=${this._filters["ha-filter-labels"]}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-labels"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-labels>
        <ha-filter-categories
          scope="helpers"
          .value=${this._filters["ha-filter-categories"]}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-categories"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-categories>
        <ha-filter-voice-assistants
          .value=${this._filters["ha-filter-voice-assistants"]}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-voice-assistants"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-voice-assistants>

        ${
          !this.narrow
            ? html`<ha-dropdown
                  slot="selection-bar"
                  @wa-select=${this._handleBulkCategory}
                >
                  <ha-assist-chip
                    slot="trigger"
                    .label=${this._i18n.localize(
                      "ui.panel.config.automation.picker.bulk_actions.move_category"
                    )}
                  >
                    <ha-svg-icon
                      slot="trailing-icon"
                      .path=${mdiMenuDown}
                    ></ha-svg-icon>
                  </ha-assist-chip>
                  ${this._renderCategoryItems()}
                </ha-dropdown>
                ${
                  labelsInOverflow
                    ? nothing
                    : html`<ha-dropdown
                        slot="selection-bar"
                        @wa-select=${this._handleBulkLabel}
                      >
                        <ha-assist-chip
                          slot="trigger"
                          .label=${this._i18n.localize(
                            "ui.panel.config.automation.picker.bulk_actions.add_label"
                          )}
                        >
                          <ha-svg-icon
                            slot="trailing-icon"
                            .path=${mdiMenuDown}
                          ></ha-svg-icon>
                        </ha-assist-chip>
                        ${this._renderLabelItems()}
                      </ha-dropdown>`
                }
                ${
                  areasInOverflow
                    ? nothing
                    : html`<ha-dropdown
                        slot="selection-bar"
                        @wa-select=${this._handleBulkArea}
                      >
                        <ha-assist-chip
                          slot="trigger"
                          .label=${this._i18n.localize(
                            "ui.panel.config.devices.picker.bulk_actions.move_area"
                          )}
                        >
                          <ha-svg-icon
                            slot="trailing-icon"
                            .path=${mdiMenuDown}
                          ></ha-svg-icon>
                        </ha-assist-chip>
                        ${this._renderAreaItems()}
                      </ha-dropdown>`
                }`
            : nothing
        }
        ${
          this.narrow || areasInOverflow
            ? html` <ha-dropdown
                slot="selection-bar"
                @wa-select=${this._handleBulkAction}
              >
                ${
                  this.narrow
                    ? html`<ha-assist-chip
                        .label=${this._i18n.localize(
                          "ui.panel.config.automation.picker.bulk_action"
                        )}
                        slot="trigger"
                      >
                        <ha-svg-icon
                          slot="trailing-icon"
                          .path=${mdiMenuDown}
                        ></ha-svg-icon>
                      </ha-assist-chip>`
                    : html`<ha-icon-button
                        .path=${mdiDotsVertical}
                        .label=${this._i18n.localize(
                          "ui.panel.config.automation.picker.bulk_action"
                        )}
                        slot="trigger"
                      ></ha-icon-button>`
                }
                ${
                  this.narrow
                    ? html`<ha-dropdown-item>
                        ${this._i18n.localize(
                          "ui.panel.config.automation.picker.bulk_actions.move_category"
                        )}
                        ${this._renderCategoryItems("submenu")}
                      </ha-dropdown-item>`
                    : nothing
                }
                ${
                  this.narrow || labelsInOverflow
                    ? html`<ha-dropdown-item>
                        ${this._i18n.localize(
                          "ui.panel.config.automation.picker.bulk_actions.add_label"
                        )}
                        ${this._renderLabelItems("submenu")}
                      </ha-dropdown-item>`
                    : nothing
                }
                ${
                  this.narrow || areasInOverflow
                    ? html`<ha-dropdown-item>
                        ${this._i18n.localize(
                          "ui.panel.config.devices.picker.bulk_actions.move_area"
                        )}
                        ${this._renderAreaItems("submenu")}
                      </ha-dropdown-item>`
                    : nothing
                }
              </ha-dropdown>`
            : nothing
        }

        <ha-integration-overflow-menu
          slot="toolbar-icon"
        ></ha-integration-overflow-menu>
        <ha-button slot="fab" size="l" @click=${this._createHelper}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.helpers.picker.create_helper")}
        </ha-button>
      </hass-tabs-subpage-data-table>
      <ha-dropdown
        id="overflow-menu"
        @wa-select=${this._handleOverflowAction}
        @wa-after-show=${this._overflowMenuOpened}
        @wa-after-hide=${this._overflowMenuClosed}
      >
        ${this._renderOverflowItems()}
      </ha-dropdown>
    `;
  }

  private _renderOverflowItems() {
    const helper = this._overflowHelper;
    if (!helper) {
      return nothing;
    }

    const hasError =
      helper.configEntry && ERROR_STATES.includes(helper.configEntry.state);
    return html`
      ${
        hasError
          ? html`
              <ha-dropdown-item value="error" variant="danger">
                <ha-svg-icon .path=${mdiAlertCircle} slot="icon"></ha-svg-icon>
                ${this._i18n.localize("ui.panel.config.helpers.picker.error_information")}
              </ha-dropdown-item>
            `
          : nothing
      }
      <ha-dropdown-item value="settings">
        <ha-svg-icon .path=${mdiCog} slot="icon"></ha-svg-icon>
        ${this._i18n.localize("ui.panel.config.automation.picker.show_settings")}
      </ha-dropdown-item>
      <ha-dropdown-item value="edit_category">
        <ha-svg-icon .path=${mdiTag} slot="icon"></ha-svg-icon>
        ${this._i18n.localize(`ui.panel.config.automation.picker.${helper.category ? "edit_category" : "assign_category"}`)}
      </ha-dropdown-item>
      ${
        hasError && helper.editable && helper.entity === undefined
          ? html`
              <ha-dropdown-item value="delete_entry" variant="danger">
                <ha-svg-icon .path=${mdiTrashCan} slot="icon"></ha-svg-icon>
                ${this._i18n.localize("ui.common.delete")}
              </ha-dropdown-item>
            `
          : nothing
      }
      ${
        this._diagnosticHandlers?.[helper.type] && helper.configEntry
          ? html`
              <ha-dropdown-item value="diagnostics">
                <ha-svg-icon .path=${mdiDownload} slot="icon"></ha-svg-icon>
                ${this._i18n.localize("ui.panel.config.integrations.config_entry.download_diagnostics")}
              </ha-dropdown-item>
            `
          : nothing
      }
      ${
        helper.editable && helper.entity_id
          ? html`
              <wa-divider></wa-divider>
              ${
                isHelperDomain(helper.type)
                  ? html`
                      <ha-dropdown-item value="duplicate">
                        <ha-svg-icon
                          .path=${mdiContentDuplicate}
                          slot="icon"
                        ></ha-svg-icon>
                        ${this._i18n.localize("ui.common.duplicate")}
                      </ha-dropdown-item>
                    `
                  : nothing
              }
              <ha-dropdown-item value="delete" variant="danger">
                <ha-svg-icon .path=${mdiDelete} slot="icon"></ha-svg-icon>
                ${this._i18n.localize("ui.common.delete")}
              </ha-dropdown-item>
            `
          : nothing
      }
    `;
  }

  private _filterExpanded(ev) {
    if (ev.detail.expanded) {
      this._expandedFilter = ev.target.localName;
    } else if (this._expandedFilter === ev.target.localName) {
      this._expandedFilter = undefined;
    }
  }

  private _filterChanged(ev) {
    this._setFilter(ev.target.localName, ev.detail.value, ev.detail.items);
  }

  private _setFilter(
    type: string,
    value: DataTableFiltersValue,
    items: Set<string> | undefined
  ) {
    const filters = { ...this._filters, [type]: value };

    // A filter also sends the value it was given, once it has found its items.
    // Only a change to what the URL holds is the user's, so a link isn't stored.
    if (
      helpersFilterQueryString(filters) !==
      helpersFilterQueryString(this._filters)
    ) {
      this._storageFilters = {
        ...this._storageFilters,
        [type]: value,
      };
    }

    this._filters = filters;
    this._filteredItems = { ...this._filteredItems, [type]: items };
    this._writeFilters();
    this._applyFilters();
  }

  private _groupActions = memoizeOne(categoryGroupActions);

  private _areaGroupActions = memoizeOne(areaGroupActions);

  private _categoryDeleted = (categoryId: string) => {
    const value = listFilterValue(this._filters["ha-filter-categories"]);

    if (!value?.ids?.includes(categoryId)) {
      return;
    }

    this._setFilter(
      "ha-filter-categories",
      { ...value, ids: value.ids.filter((id) => id !== categoryId) },
      undefined
    );
  };

  private _applyFilters() {
    if (!this._helperEntities) {
      return;
    }

    const entityReg = entityRegistryByEntityId(this._entityReg || []);
    const helperIds = new Set([
      ...this._helperEntities.map((stateItem) => stateItem.entity_id),
      ...(this._disabledEntityEntries || []).map((entry) => entry.entity_id),
    ]);

    let items: Set<string> | undefined;

    // Keep the helpers that pass a filter
    const restrict = (passes: (entityId: string) => boolean) => {
      items = new Set([...(items ?? helperIds)].filter(passes));
    };

    for (const itms of Object.values(this._filteredItems)) {
      if (itms) {
        restrict((entityId) => itms.has(entityId));
      }
    }

    for (const [key, filter] of Object.entries(this._filters)) {
      if (!hasFilterSelection(filter)) {
        continue;
      }
      if (key === "ha-filter-labels") {
        restrict((entityId) =>
          matchesListFilter(filter, entityReg[entityId]?.labels)
        );
      } else if (key === "ha-filter-categories") {
        restrict((entityId) =>
          matchesListFilter(filter, [entityReg[entityId]?.categories.helpers])
        );
      } else if (key === "ha-filter-voice-assistants") {
        restrict((entityId) =>
          matchesListFilter(
            filter,
            getEntityVoiceAssistantsIds(this._entityReg || [], entityId)
          )
        );
      }
    }

    this._filteredHelperEntityIds = items ? [...items] : undefined;
  }

  // The domain an add link asked for, started once the table is there
  private _addDomain?: string;

  public connectedCallback() {
    // Leave the add path before the URL is read, so the table params are kept
    // on the helpers page itself. The route isn't set yet on the first
    // connect, so this reads the URL. navigate() would only replace it after
    // the table params are written, and drop them.
    if (currentPath() === "/config/helpers/add") {
      const params = new URLSearchParams(mainWindow.location.search);
      this._addDomain = params.get("domain") ?? undefined;
      params.delete("domain");
      const queryString = params.toString() ? `?${params}` : "";
      replaceCurrentUrl(
        __DEMO__
          ? `${mainWindow.location.pathname}${queryString}#/config/helpers`
          : `/config/helpers${queryString}`
      );
      fireEvent(mainWindow, "location-changed", { replace: true });
      // Opened once the table is there, see updated()
      this.requestUpdate();
    }
    super.connectedCallback();
    this._subscribe();
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  // Links, like the ones on a device page, say in the URL what to show. The
  // router keeps the page open, so a link can land on it.
  private _applyLink() {
    const searchParams = this._filterParams.searchParams();
    const link = searchParams ? helpersLinkFromUrl(searchParams) : undefined;

    // Shown, but not stored as the user's choice
    if (link) {
      this._tableSettings.showSearch(link.search);
      this._filters = link.filters;
      this._applyFilters();
    } else if (searchParams?.toString() === "") {
      // Opened again without params, like from the sidebar. Written once the
      // table has seen the URL without params, so it restores what it stored
      this._filters = this._storageFilters;
      this._applyFilters();
      queueMicrotask(() => this._writeFilters());

      return;
    }

    this._writeFilters();
  }

  private _writeFilters() {
    this._filterParams.write(helpersFilterQueryParams(this._filters));
  }

  private _clearFilter() {
    this._filters = {};
    this._filteredItems = {};
    this._storageFilters = {};
    this._writeFilters();
    this._applyFilters();
  }

  private _editCategory(helper: any) {
    const entityReg = entityRegistryByEntityId(this._entityReg || [])[
      helper.entity_id
    ];
    if (!entityReg) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.helpers.picker.no_category_support"
        ),
        text: this._i18n.localize(
          "ui.panel.config.helpers.picker.no_category_entity_reg"
        ),
      });
      return;
    }
    showAssignCategoryDialog(this, {
      scope: "helpers",
      entityReg,
    });
  }

  private _handleBulkCategory = (ev: HaDropdownSelectEvent) => {
    const value = ev.detail.item.value;
    if (value === "category_create") {
      this._bulkCreateCategory();
      return;
    }
    if (value === "category_none") {
      this._bulkAddCategory(null);
      return;
    }
    if (value?.startsWith("category_")) {
      this._bulkAddCategory(value.substring(9));
    }
  };

  private async _bulkAddCategory(category: string | null) {
    const promises: Promise<UpdateEntityRegistryEntryResult>[] = [];
    this._selected.forEach((entityId) => {
      promises.push(
        updateEntityRegistryEntry(this._api.callWS, entityId, {
          categories: { helpers: category },
        })
      );
    });
    const result = await Promise.allSettled(promises);
    if (hasRejectedItems(result)) {
      const rejected = rejectedItems(result);
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.common.multiselect.failed",
          {
            number: rejected.length,
          }
        ),
        text: html`<pre>
${rejected
            .map((r) => r.reason.message || r.reason.code || r.reason)
            .join("\r\n")}</pre>`,
      });
    }
  }

  private _handleBulkLabel = (ev: HaDropdownSelectEvent) => {
    ev.preventDefault();
    const value = ev.detail.item.value;
    if (value === "label_create") {
      this._bulkCreateLabel();
      return;
    }
    if (value?.startsWith("label_")) {
      const action = (ev.detail.item as any).action;
      this._bulkLabel(value.substring(6), action);
    }
  };

  private async _bulkLabel(label: string, action: "add" | "remove") {
    const promises: Promise<UpdateEntityRegistryEntryResult>[] = [];
    this._selected.forEach((entityId) => {
      const labels = this._labelsForEntity(entityId);
      promises.push(
        updateEntityRegistryEntry(this._api.callWS, entityId, {
          labels:
            action === "add"
              ? labels.concat(label)
              : labels.filter((lbl) => lbl !== label),
        })
      );
    });
    const result = await Promise.allSettled(promises);
    if (hasRejectedItems(result)) {
      const rejected = rejectedItems(result);
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.common.multiselect.failed",
          {
            number: rejected.length,
          }
        ),
        text: html`<pre>
${rejected
            .map((r) => r.reason.message || r.reason.code || r.reason)
            .join("\r\n")}</pre>`,
      });
    }
  }

  private _handleBulkArea = (ev: HaDropdownSelectEvent) => {
    const value = ev.detail.item.value;
    if (value === "area_create") {
      this._bulkCreateArea();
      return;
    }
    if (value === "area_none") {
      this._bulkAddArea(null);
      return;
    }
    if (value?.startsWith("area_")) {
      this._bulkAddArea(value.substring(5));
    }
  };

  private async _bulkAddArea(area: string | null) {
    const promises: Promise<UpdateEntityRegistryEntryResult>[] = [];
    this._selected.forEach((entityId) => {
      promises.push(
        updateEntityRegistryEntry(this._api.callWS, entityId, {
          area_id: area,
        })
      );
    });
    const result = await Promise.allSettled(promises);
    if (hasRejectedItems(result)) {
      const rejected = rejectedItems(result);
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.common.multiselect.failed",
          {
            number: rejected.length,
          }
        ),
        text: html`<pre>
${rejected
            .map((r) => r.reason.message || r.reason.code || r.reason)
            .join("\r\n")}</pre>`,
      });
    }
  }

  private _handleSelectionChanged(
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void {
    this._selected = ev.detail.value;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._fetchEntitySources();

    if (isComponentLoaded(this._hassConfig, "diagnostics")) {
      fetchDiagnosticHandlers(this._api.callWS).then((infos) => {
        const handlers = {};
        for (const info of infos) {
          handlers[info.domain] = info.handlers.config_entry;
        }
        this._diagnosticHandlers = handlers;
      });
    }
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);

    if (changedProps.has("_connection")) {
      this._subscribe();
    }

    if (this._addDomain && this._dataTable) {
      this._handleAdd(this._dataTable);
    }
  }

  private async _fetchEntitySources() {
    const [entitySources, fetchedManifests] = await Promise.all([
      fetchEntitySourcesWithCache(this._api.callWS, this._states ?? {}),
      fetchIntegrationManifests(this._api.callWS),
    ]);

    const manifests: Record<string, IntegrationManifest> = {};

    for (const manifest of fetchedManifests) {
      if (manifest.integration_type === "helper") {
        manifests[manifest.domain] = manifest;
      }
    }

    this._helperManifests = manifests;

    const entityDomains = {};
    const domains = new Set<string>();

    for (const [entity, source] of Object.entries(entitySources)) {
      const domain = source.domain;
      if (!(domain in manifests)) {
        continue;
      }
      entityDomains[entity] = domain;
      domains.add(domain);
    }

    if (domains.size) {
      this._i18n.loadBackendTranslation("title", [...domains]);
    }

    this._entitySource = entityDomains;
  }

  private async _handleAdd(dataTable: HaTabsSubpageDataTable) {
    const domain = this._addDomain;
    this._addDomain = undefined;
    if (!domain) {
      return;
    }

    // The dialog adds a history entry. Let the table write its search,
    // sorting and grouping first, or they would only be on that entry and
    // be lost when it closes.
    await dataTable.updateComplete;

    if (isHelperDomain(domain)) {
      showHelperDetailDialog(this, {
        domain,
        navigateToResult: true,
      });
      return;
    }
    const handlers = await getConfigFlowHandlers(this._api.callApi, "helper");

    if (!handlers.includes(domain)) {
      const integrations = await getConfigFlowHandlers(
        this._api.callApi,
        "integration"
      );
      if (integrations.includes(domain)) {
        navigate(`/config/integrations/add?domain=${domain}`, {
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
      return;
    }
    const localize = await this._i18n.loadBackendTranslation(
      "title",
      domain,
      true
    );
    if (
      !(await showConfirmationDialog(this, {
        title: this._i18n.localize("ui.panel.config.integrations.confirm_new", {
          integration: domainToName(localize, domain),
        }),
      }))
    ) {
      return;
    }
    showConfigFlowDialog(this, {
      startFlowHandler: domain,
      manifest: await fetchIntegrationManifest(this._api, domain),
      navigateToResult: true,
    });
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);

    if (!this.hasUpdated) {
      this._filters = this._storageFilters;
      this._applyLink();
    }

    if (
      !this._entityReg ||
      !this._configEntries ||
      !this._entitySource ||
      !this._helperManifests ||
      !this._states
    ) {
      return;
    }

    if (
      (changedProps.has("_helperManifests") ||
        changedProps.has("_entityReg") ||
        changedProps.has("_configEntries")) &&
      this._helperManifests
    ) {
      this._disabledEntityEntries = this._entityReg.filter(
        (e) =>
          e.disabled_by &&
          (e.platform in this._helperManifests! ||
            (e.config_entry_id && e.config_entry_id in this._configEntries!))
      );
    }

    const changed =
      !this._helperEntities ||
      changedProps.has("_entityReg") ||
      changedProps.has("_configEntries") ||
      changedProps.has("_entitySource") ||
      changedProps.has("_states");

    if (!changed) {
      return;
    }

    const entityIds = this._helperEntityIds(
      this._entityReg,
      this._entitySource,
      this._helperManifests
    );

    const newHelpers = Object.values(this._states).filter(
      (entity) =>
        isHelperDomain(computeStateDomain(entity)) ||
        (entityIds.has(entity.entity_id) && !entity.attributes.restored)
    );

    if (
      !this._helperEntities ||
      this._helperEntities.length !== newHelpers.length ||
      !this._helperEntities.every((val, idx) =>
        equalHelperEntity(newHelpers[idx], val, this._formatEntityName)
      )
    ) {
      this._helperEntities = newHelpers;
      if (Object.keys(this._filters).length > 0) {
        this._applyFilters();
      }
    }
  }

  private async _openEditDialog(ev: CustomEvent): Promise<void> {
    const id = (ev.detail as RowClickedEvent).id;
    if (id.includes(".")) {
      showMoreInfoDialog(this, { entityId: id });
    } else {
      showOptionsFlowDialog(this, this._configEntries![id]);
    }
  }

  private _showError(helper: HelperItem) {
    showAlertDialog(this, {
      title: this._i18n.localize("ui.errors.config.configuration_error"),
      text: renderConfigEntryError(this._i18n, helper.configEntry!),
      warning: true,
    });
  }

  private async _deleteEntry(helper: HelperItem) {
    const confirmed = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.integrations.config_entry.delete_confirm_title",
        { title: helper.configEntry!.title }
      ),
      text: this._i18n.localize(
        "ui.panel.config.integrations.config_entry.delete_confirm_text"
      ),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }
    deleteConfigEntry(this._api, helper.id);
  }

  private async _downloadDiagnostics(helper: HelperItem) {
    const url = getConfigEntryDiagnosticsDownloadUrl(
      helper.configEntry!.entry_id
    );
    const signedUrl = await getSignedPath(this._api.callWS, url);
    fileDownload(signedUrl.path);
  }

  private _openSettings(helper: HelperItem) {
    if (helper.entity) {
      showMoreInfoDialog(this, {
        entityId: helper.entity_id,
        view: "settings",
      });
    } else {
      showOptionsFlowDialog(this, helper.configEntry!);
    }
  }

  private async _deleteHelper(helper: HelperItem) {
    if (!helper.entity_id) {
      return;
    }

    const confirmed = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.helpers.picker.delete_confirm_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.helpers.picker.delete_confirm_text",
        { name: helper.name }
      ),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    try {
      // For old-style helpers (input_boolean, etc.), use HELPERS_CRUD
      if (isHelperDomain(helper.type)) {
        const entityReg = this._entityReg?.find(
          (e) => e.entity_id === helper.entity_id
        );
        if (
          !entityReg?.unique_id ||
          !isComponentLoaded(this._hassConfig, helper.type)
        ) {
          throw new Error(
            this._i18n.localize("ui.panel.config.helpers.picker.delete_failed")
          );
        }
        await HELPERS_CRUD[helper.type as HelperDomain].delete(
          this._api.callWS,
          entityReg.unique_id
        );
        return;
      }

      // For config entry-based helpers, delete the config entry
      if (helper.configEntry) {
        await deleteConfigEntry(this._api, helper.configEntry.entry_id);
      }
    } catch (err: any) {
      showAlertDialog(this, {
        text:
          err.message ||
          this._i18n.localize("ui.panel.config.helpers.picker.delete_failed"),
      });
    }
  }

  private async _duplicateHelper(helper: HelperItem) {
    if (!isHelperDomain(helper.type)) {
      return;
    }

    const entityReg = this._entityReg?.find(
      (entry) => entry.entity_id === helper.entity_id
    );
    if (!entityReg?.unique_id) {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.helpers.picker.duplicate_failed"
        ),
      });
      return;
    }

    const config = (
      await HELPERS_CRUD[helper.type].fetch(this._api.callWS).catch(() => [])
    ).find((item) => item.id === entityReg.unique_id);
    if (!config) {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.helpers.picker.duplicate_failed"
        ),
      });
      return;
    }

    const { id: _id, ...item } = config;
    showHelperDetailDialog(this, {
      domain: helper.type,
      item: {
        ...item,
        name: this._i18n.localize(
          "ui.panel.config.helpers.picker.duplicate_name",
          { name: config.name }
        ),
      },
      navigateToResult: true,
    });
  }

  private _createHelper() {
    showHelperDetailDialog(this, { navigateToResult: true });
  }

  private _bulkCreateCategory = () => {
    showCategoryRegistryDetailDialog(this, {
      scope: "helpers",
      createEntry: async (values) => {
        const category = await createCategoryRegistryEntry(
          this._api.callWS,
          "helpers",
          values
        );
        this._bulkAddCategory(category.category_id);
        return category;
      },
    });
  };

  private _bulkCreateLabel = () => {
    showLabelDetailDialog(this, {
      createEntry: async (values) => {
        const label = await createLabelRegistryEntry(this._api.callWS, values);
        this._bulkLabel(label.label_id, "add");
      },
    });
  };

  private _bulkCreateArea = () => {
    showAreaRegistryDetailDialog(this, {
      createEntry: async (values) => {
        const area = await createAreaRegistryEntry(this._api, values);
        this._bulkAddArea(area.area_id);
        return area;
      },
    });
  };

  private _renderCategoryItems = (slot = "") =>
    html`${this._categories?.map(
        (category) =>
          html`<ha-dropdown-item
            .slot=${slot}
            .value=${`category_${category.category_id}`}
          >
            ${
              category.icon
                ? html`<ha-icon slot="icon" .icon=${category.icon}></ha-icon>`
                : html`<ha-svg-icon slot="icon" .path=${mdiTag}></ha-svg-icon>`
            }
            ${category.name}
          </ha-dropdown-item>`
      )}
      <ha-dropdown-item .slot=${slot} value="category_none">
        ${this._i18n.localize(
          "ui.panel.config.automation.picker.bulk_actions.no_category"
        )}
      </ha-dropdown-item>
      <wa-divider .slot=${slot}></wa-divider>
      <ha-dropdown-item .slot=${slot} value="category_create">
        ${this._i18n.localize("ui.panel.config.category.editor.add")}
      </ha-dropdown-item>`;

  private _renderLabelItems = (slot = "") =>
    html`${this._labels?.map((label) => {
        const selected = this._selected.every((entityId) =>
          this._labelsForEntity(entityId).includes(label.label_id)
        );
        const partial =
          !selected &&
          this._selected.some((entityId) =>
            this._labelsForEntity(entityId).includes(label.label_id)
          );
        return html`<ha-dropdown-item
          .slot=${slot}
          .value=${`label_${label.label_id}`}
          .action=${selected ? "remove" : "add"}
          type="checkbox"
          .checked=${selected}
          .indeterminate=${partial}
        >
          <ha-label .color=${label.color} .description=${label.description}>
            ${
              label.icon
                ? html`<ha-icon slot="icon" .icon=${label.icon}></ha-icon>`
                : nothing
            }
            ${label.name}
          </ha-label>
        </ha-dropdown-item>`;
      })}
      <wa-divider .slot=${slot}></wa-divider>
      <ha-dropdown-item .slot=${slot} value="label_create">
        ${this._i18n.localize("ui.panel.config.labels.add_label")}
      </ha-dropdown-item>`;

  private _renderAreaItems = (slot = "") =>
    html`${Object.values(this._registries.areas).map(
        (area) =>
          html`<ha-dropdown-item .slot=${slot} .value=${`area_${area.area_id}`}>
            ${
              area.icon
                ? html`<ha-icon slot="icon" .icon=${area.icon}></ha-icon>`
                : html`<ha-svg-icon
                    slot="icon"
                    .path=${mdiTextureBox}
                  ></ha-svg-icon>`
            }
            ${area.name}
          </ha-dropdown-item>`
      )}
      <ha-dropdown-item .slot=${slot} value="area_none">
        ${
          // Clearing the area of a device entity falls back to the device area.
          // Use the full registry: hass.entities omits disabled entities.
          this._selected.some(
            (entityId) =>
              entityRegistryByEntityId(this._entityReg || [])[entityId]
                ?.device_id
          )
            ? this._i18n.localize(
                "ui.dialogs.entity_registry.editor.use_device_area"
              )
            : this._i18n.localize(
                "ui.panel.config.devices.picker.bulk_actions.no_area"
              )
        }
      </ha-dropdown-item>
      <wa-divider .slot=${slot}></wa-divider>
      <ha-dropdown-item .slot=${slot} value="area_create">
        ${this._i18n.localize(
          "ui.panel.config.devices.picker.bulk_actions.add_area"
        )}
      </ha-dropdown-item>`;

  private _handleBulkAction = (ev) => {
    const item = ev.detail.item;
    const value = item.value;

    if (!value) {
      return;
    }

    if (value.startsWith("category_")) {
      if (value === "category_create") {
        this._bulkCreateCategory();
      } else if (value === "category_none") {
        this._bulkAddCategory(null);
      } else {
        this._bulkAddCategory(value.substring(9));
      }
      return;
    }

    if (value.startsWith("label_")) {
      if (value === "label_create") {
        this._bulkCreateLabel();
      } else {
        const action = item.action;
        this._bulkLabel(value.substring(6), action);
      }
      return;
    }

    if (value.startsWith("area_")) {
      if (value === "area_create") {
        this._bulkCreateArea();
      } else if (value === "area_none") {
        this._bulkAddArea(null);
      } else {
        this._bulkAddArea(value.substring(5));
      }
    }
  };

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
        :host {
          display: block;
        }
        hass-tabs-subpage-data-table {
          --data-table-row-height: 60px;
        }
        hass-tabs-subpage-data-table.narrow {
          --data-table-row-height: 72px;
        }
        ha-assist-chip {
          --ha-assist-chip-container-shape: 10px;
        }
        ha-dropdown[slot="selection-bar"]::part(menu),
        ha-dropdown[slot="selection-bar"]::part(submenu) {
          --auto-size-available-width: calc(50vw - var(--ha-space-4));
        }
        ha-dropdown ha-assist-chip {
          --ha-assist-chip-trailing-space: 8px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-helpers": HaConfigHelpers;
  }
}
