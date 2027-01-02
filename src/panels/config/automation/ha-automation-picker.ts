import "@home-assistant/webawesome/dist/components/divider/divider";
import { ResizeController } from "@lit-labs/observers/resize-controller";
import {
  mdiCloseThick,
  mdiCog,
  mdiContentDuplicate,
  mdiDelete,
  mdiDotsVertical,
  mdiExclamationThick,
  mdiHelpCircleOutline,
  mdiInformationOutline,
  mdiMenuDown,
  mdiOpenInNew,
  mdiPlay,
  mdiPlus,
  mdiRobotHappy,
  mdiTag,
  mdiTextureBox,
  mdiToggleSwitch,
  mdiToggleSwitchOffOutline,
  mdiTransitConnection,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { QueryParamsController } from "../../../common/controllers/query-params-controller";
import { consume } from "../../../common/decorators/consume";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { storage } from "../../../common/decorators/storage";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import { stopPropagation } from "../../../common/dom/stop_propagation";
import { navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import {
  automationsFilterQueryParamConfig,
  automationsFilterQueryParams,
  automationsFilterQueryString,
  automationsLinkFromUrl,
} from "../../../common/url/automations-query-params";
import { deepEqual } from "../../../common/util/deep-equal";
import {
  hasRejectedItems,
  rejectedItems,
} from "../../../common/util/promise-all-settled-results";
import "../../../components/chips/ha-assist-chip";
import type {
  DataTableColumnContainer,
  DataTableRowData,
  RowClickedEvent,
  SelectionChangedEvent,
} from "../../../components/data-table/ha-data-table";
import "../../../components/data-table/ha-data-table-labels";
import "../../../components/ha-button";
import "../../../components/ha-dropdown";
import type {
  HaDropdown,
  HaDropdownSelectEvent,
} from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-filter-blueprints";
import "../../../components/ha-filter-categories";
import "../../../components/ha-filter-devices";
import "../../../components/ha-filter-entities";
import "../../../components/ha-filter-floor-areas";
import "../../../components/ha-filter-labels";
import "../../../components/ha-filter-voice-assistants";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/ha-switch";
import type { HaSwitch } from "../../../components/ha-switch";
import "../../../components/ha-tooltip";
import { createAreaRegistryEntry } from "../../../data/area/area_registry";
import type { AutomationEntity } from "../../../data/automation";
import {
  deleteAutomation,
  duplicateAutomation,
  fetchAutomationFileConfig,
  getAutomationStateConfig,
  triggerAutomationActions,
} from "../../../data/automation";
import type { CategoryRegistryEntry } from "../../../data/category_registry";
import {
  createCategoryRegistryEntry,
  subscribeCategoryRegistry,
} from "../../../data/category_registry";
import type { CloudStatus } from "../../../data/cloud";
import {
  apiContext,
  areasContext,
  configContext,
  connectionContext,
  entitiesContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  labelsContext,
  uiContext,
} from "../../../data/context";
import type {
  DataTableFilter,
  DataTableFilters,
} from "../../../data/data_table_filters";
import {
  deserializeFilters,
  countActiveFilters,
  isFilterUsed,
  isRelatedItemsFilterUsed,
  listFilterValue,
  matchesListFilter,
  serializeFilters,
} from "../../../data/data_table_filters";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type {
  EntityRegistryEntry,
  UpdateEntityRegistryEntryResult,
} from "../../../data/entity/entity_registry";
import { updateEntityRegistryEntry } from "../../../data/entity/entity_registry";
import { getEntityVoiceAssistantsIds } from "../../../data/expose";
import type { LabelRegistryEntry } from "../../../data/label/label_registry";
import { createLabelRegistryEntry } from "../../../data/label/label_registry";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { HaTabsSubpageDataTable } from "../../../layouts/hass-tabs-subpage-data-table";
import { haStyle } from "../../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantFormatters,
  HomeAssistantUI,
  Route,
} from "../../../types";
import { documentationUrl } from "../../../util/documentation-url";
import { turnOnOffEntity } from "../../lovelace/common/entity/turn-on-off-entity";
import { areaGroupActions } from "../areas/area-group-actions";
import { showAreaRegistryDetailDialog } from "../areas/show-dialog-area-registry-detail";
import { showAssignCategoryDialog } from "../category/show-dialog-assign-category";
import { categoryGroupActions } from "../category/category-group-actions";
import { showCategoryRegistryDetailDialog } from "../category/show-dialog-category-registry-detail";
import {
  getAreaTableColumn,
  getCategoryTableColumn,
  getEntityIdHiddenTableColumn,
  getLabelsTableColumn,
  getTriggeredAtTableColumn,
} from "../common/data-table-columns";
import { configSections } from "../config-sections";
import { showLabelDetailDialog } from "../labels/show-dialog-label-detail";
import {
  getAssistantsSortableKey,
  getAssistantsTableColumn,
} from "../voice-assistants/expose/assistants-table-column";
import { getAvailableAssistants } from "../voice-assistants/expose/available-assistants";
import { showNewAutomationDialog } from "./show-dialog-new-automation";
import { renderAddShortcutTooltip } from "../../../mixins/keyboard-shortcut-mixin";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";

const renderIconBadge = (path: string, color: string) => html`
  <div
    style=${styleMap({
      position: "absolute",
      top: "-5px",
      insetInlineEnd: "-7px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      backgroundColor: color,
      boxShadow: "0 0 0 2px var(--data-table-background-color)",
      color: "var(--data-table-background-color)",
      "--mdc-icon-size": "12px",
    })}
  >
    <ha-svg-icon style="margin: 0;" .path=${path}></ha-svg-icon>
  </div>
`;

type AutomationItem = AutomationEntity & {
  name: string;
  area: string | undefined;
  last_triggered: string | undefined;
  formatted_state: string;
  category: string | undefined;
  label_entries: LabelRegistryEntry[];
  labels: string[]; // search only
  assistants: string[];
  assistants_sortable_key: string | undefined;
};

@customElement("ha-automation-picker")
class HaAutomationPicker extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  private _ui!: ContextType<typeof uiContext>;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ dockedSidebar }) => dockedSidebar,
  })
  private _dockedSidebar!: HomeAssistantUI["dockedSidebar"];

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({
    context: connectionContext,
    subscribe: true,
    transform: (value) => value?.connection,
  })
  private _connection?: Connection;

  private _unsubCategories?: UnsubscribeFunc;

  private _categoriesConnection?: Connection;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ attribute: false }) public automations!: AutomationEntity[];

  @state() private _filteredEntityIds?: string[] | null;

  private _tableSettings = new DataTableSettingsController(
    this,
    {
      search: "automation-table-search",
      sorting: "automation-table-sort",
      grouping: "automation-table-grouping",
    },
    { defaultGrouping: "category" }
  );

  @state()
  private _filters: DataTableFilters = {};

  @storage({
    storage: "sessionStorage",
    key: "automation-table-filters-full",
    state: false,
    subscribe: false,
    serializer: serializeFilters,
    deserializer: deserializeFilters,
  })
  private _storageFilters: DataTableFilters = {};

  // The filters are kept in the URL by the page, the search, sorting and
  // grouping by the table
  private _filterParams = new QueryParamsController(
    this,
    automationsFilterQueryParamConfig,
    {
      enabled: () => true,
      navigated: () => this._applyLink(),
    }
  );

  @state() private _expandedFilter?: string;

  @state() private _selected: string[] = [];

  @state()
  _categories!: CategoryRegistryEntry[];

  @consume({ context: labelsContext, subscribe: true })
  @state()
  _labels: LabelRegistryEntry[] = [];

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  _entityReg: EntityRegistryEntry[] = [];

  @state() private _overflowAutomation?: AutomationItem;

  @storage({
    key: "automation-table-collapsed",
    state: false,
    subscribe: false,
  })
  private _activeCollapsed?: string;

  @storage({
    key: "automation-table-column-order",
    state: false,
    subscribe: false,
  })
  private _activeColumnOrder?: string[];

  @storage({
    key: "automation-table-hidden-columns",
    state: false,
    subscribe: false,
  })
  private _activeHiddenColumns?: string[];

  @query("#overflow-menu") private _overflowMenu!: HaDropdown;

  @query("hass-tabs-subpage-data-table", true)
  private _dataTable!: HaTabsSubpageDataTable;

  private _sizeController = new ResizeController(this, {
    callback: (entries) => entries[0]?.contentRect.width,
  });

  private get _availableAssistants() {
    return getAvailableAssistants(this.cloudStatus, this._config.config);
  }

  private _openingOverflow = false;

  private _automations = memoizeOne(
    (
      automations: AutomationEntity[],
      entityReg: EntityRegistryEntry[],
      areas: HomeAssistant["areas"],
      formatters: HomeAssistantFormatters,
      categoryReg?: CategoryRegistryEntry[],
      labelReg?: LabelRegistryEntry[],
      filteredAutomations?: string[] | null
    ): AutomationItem[] => {
      if (filteredAutomations === null) {
        return [];
      }
      // Build lookups once instead of scanning the registries for every row.
      const entityRegLookup = new Map(
        entityReg.map((reg) => [reg.entity_id, reg])
      );
      const labelLookup = labelReg
        ? new Map(labelReg.map((label) => [label.label_id, label]))
        : undefined;
      return (
        filteredAutomations
          ? automations.filter((automation) =>
              filteredAutomations!.includes(automation.entity_id)
            )
          : automations
      ).map((automation) => {
        const entityRegEntry = entityRegLookup.get(automation.entity_id);
        const category = entityRegEntry?.categories.automation;
        const labels = labelReg && entityRegEntry?.labels;
        const label_entries = (labels || [])
          .map((lbl) => labelLookup!.get(lbl))
          .filter((lbl): lbl is LabelRegistryEntry => lbl !== undefined);

        const assistants = getEntityVoiceAssistantsIds(
          entityReg,
          automation.entity_id
        );
        return {
          ...automation,
          name: formatters.formatEntityName(automation),
          area: entityRegEntry?.area_id
            ? areas[entityRegEntry?.area_id]?.name
            : undefined,
          last_triggered: automation.attributes.last_triggered || undefined,
          formatted_state: formatters.formatEntityState(automation),
          category: category
            ? categoryReg?.find((cat) => cat.category_id === category)?.name
            : undefined,
          label_entries,
          labels: label_entries.map((lbl) => lbl.name),
          assistants,
          assistants_sortable_key: getAssistantsSortableKey(assistants),
          selectable: entityRegEntry !== undefined,
        };
      });
    }
  );

  private _columns = memoizeOne(
    (
      narrow: boolean,
      localize: LocalizeFunc,
      entitiesToCheck?: any[]
    ): DataTableColumnContainer<AutomationItem> => {
      const triggeredAtColumn = getTriggeredAtTableColumn<AutomationItem>(
        localize,
        this._i18n.locale,
        this._config.config
      );

      const columns: DataTableColumnContainer<AutomationItem> = {
        icon: {
          title: "",
          label: localize("ui.panel.config.automation.picker.headers.icon"),
          type: "icon",
          moveable: false,
          showNarrow: true,
          template: (automation) => {
            const unavailable = automation.state === UNAVAILABLE;
            const disabled = automation.state === "off";
            return html`<div
              style="position: relative; display: inline-flex; width: 24px; height: 24px;"
            >
              <ha-state-icon
                .stateObj=${automation}
                .stateValue=${unavailable || disabled ? "on" : undefined}
                style=${styleMap({
                  display: "flex",
                  margin: "0",
                  color: unavailable
                    ? "var(--error-color)"
                    : disabled
                      ? "var(--disabled-color)"
                      : "unset",
                })}
              ></ha-state-icon>
              ${
                unavailable
                  ? renderIconBadge(mdiExclamationThick, "var(--error-color)")
                  : disabled
                    ? renderIconBadge(mdiCloseThick, "var(--disabled-color)")
                    : nothing
              }
            </div>`;
          },
        },
        entity_id: getEntityIdHiddenTableColumn(),
        name: {
          title: localize("ui.panel.config.automation.picker.headers.name"),
          main: true,
          sortable: true,
          filterable: true,
          direction: "asc",
          flex: 2,
          extraTemplate: (automation) =>
            automation.label_entries.length
              ? html`<ha-data-table-labels
                  .clickable=${!narrow}
                  @label-clicked=${narrow ? undefined : this._labelClicked}
                  .labels=${automation.label_entries}
                ></ha-data-table-labels>`
              : nothing,
        },
        area: getAreaTableColumn(localize),
        category: getCategoryTableColumn(localize),
        labels: getLabelsTableColumn(),
        last_triggered: {
          ...triggeredAtColumn,
          template: (automation) =>
            narrow && automation.state === "off"
              ? nothing
              : triggeredAtColumn.template!(automation),
        },
        formatted_state: {
          minWidth: "82px",
          maxWidth: "82px",
          sortable: true,
          groupable: true,
          urlName: "state",
          type: "overflow",
          title: this._i18n.localize("ui.panel.config.automation.picker.state"),
          template: (automation) =>
            narrow
              ? automation.state === "off"
                ? localize("ui.panel.config.automation.picker.disabled")
                : nothing
              : html`
                  <ha-switch
                    .accessibleLabel=${automation.name}
                    @click=${stopPropagation}
                    @change=${this._handleSwitchToggle}
                    .automation=${automation}
                    .checked=${automation.state === "on"}
                  ></ha-switch>
                `,
        },
        actions: {
          lastFixed: true,
          title: "",
          label: this._i18n.localize("ui.panel.config.generic.headers.actions"),
          type: "icon-button",
          showNarrow: true,
          template: (automation) => html`
            <ha-icon-button
              .automation=${automation}
              .label=${this._i18n.localize("ui.common.overflow_menu")}
              .path=${mdiDotsVertical}
              @click=${this._showOverflowMenu}
            ></ha-icon-button>
          `,
        },
        assistants: getAssistantsTableColumn(
          localize,
          this._availableAssistants,
          entitiesToCheck
        ),
      };
      return columns;
    }
  );

  private _showOverflowMenu = (ev) => {
    if (this._overflowMenu.anchorElement === ev.target) {
      this._overflowMenu.anchorElement = undefined;
      return;
    }
    this._openingOverflow = true;
    this._overflowMenu.anchorElement = ev.target;
    this._overflowAutomation = ev.target.automation;
    this._overflowMenu.open = true;
  };

  private _overflowMenuOpened = () => {
    this._openingOverflow = false;
  };

  private _overflowMenuClosed = () => {
    // changing the anchorElement triggers a close event, ignore it
    if (this._openingOverflow) {
      return;
    }

    this._overflowMenu.anchorElement = undefined;
  };

  public connectedCallback() {
    super.connectedCallback();
    this._subscribeCategories();
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeCategories();
  }

  private _subscribeCategories() {
    if (this._connection === this._categoriesConnection) {
      return;
    }
    this._unsubscribeCategories();
    if (!this._connection || !this.isConnected) {
      return;
    }
    this._categoriesConnection = this._connection;
    this._unsubCategories = subscribeCategoryRegistry(
      this._connection,
      "automation",
      (categories) => {
        this._categories = categories;
      }
    );
  }

  private _unsubscribeCategories() {
    this._unsubCategories?.();
    this._unsubCategories = undefined;
    this._categoriesConnection = undefined;
  }

  protected render(): TemplateResult {
    const areasInOverflow =
      (this._sizeController.value && this._sizeController.value < 900) ||
      (!this._sizeController.value && this._dockedSidebar === "docked");

    const labelsInOverflow =
      areasInOverflow &&
      (!this._sizeController.value || this._sizeController.value < 700);

    const automations = this._automations(
      this.automations,
      this._entityReg,
      this._areas,
      this._formatters,
      this._categories,
      this._labels,
      this._filteredEntityIds
    );
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        back-path="/config"
        id="entity_id"
        .route=${this.route}
        .tabs=${configSections.automations}
        .searchLabel=${this._i18n.localize(
          "ui.panel.config.automation.picker.search",
          { number: automations.length }
        )}
        selectable
        .selected=${this._selected.length}
        @selection-changed=${this._handleSelectionChanged}
        has-filters
        .filters=${countActiveFilters(
          Object.values(this._filters).map((filter) => filter.value)
        )}
        .columns=${this._columns(this.narrow, this._i18n.localize, automations)}
        .initialGroupColumn=${this._tableSettings.grouping}
        .renderGroupActions=${
          this._groupActions(
            "automation",
            this._categories,
            this._tableSettings.grouping,
            this._categoryDeleted,
            this._groupToggleItems,
            this._handleGroupToggle
          ) ??
          this._areaGroupActions(
            this._tableSettings.grouping,
            this._areas,
            this._groupToggleItems,
            this._handleGroupToggle
          ) ??
          (this._tableSettings.grouping === "formatted_state"
            ? this._groupToggleMenu
            : undefined)
        }
        .initialCollapsedGroups=${this._activeCollapsed}
        .initialSorting=${this._tableSettings.sorting}
        .columnOrder=${this._activeColumnOrder}
        .hiddenColumns=${this._activeHiddenColumns}
        @columns-changed=${this._handleColumnsChanged}
        @sorting-changed=${this._tableSettings.sortingChanged}
        @grouping-changed=${this._tableSettings.groupingChanged}
        @collapsed-changed=${this._handleCollapseChanged}
        .data=${automations}
        .empty=${!this.automations.length}
        @row-click=${this._handleRowClicked}
        .noDataText=${this._i18n.localize(
          "ui.panel.config.automation.picker.no_automations"
        )}
        @clear-filter=${this._clearFilter}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        sync-url
        has-fab
        clickable
        class=${this.narrow ? "narrow" : ""}
      >
        <ha-icon-button
          slot="toolbar-icon"
          .label=${this._i18n.localize("ui.common.help")}
          .path=${mdiHelpCircleOutline}
          @click=${this._showHelp}
        ></ha-icon-button>
        <ha-filter-floor-areas
          .type=${"automation"}
          .value=${this._filters["ha-filter-floor-areas"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-floor-areas"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-floor-areas>
        <ha-filter-devices
          .type=${"automation"}
          .value=${this._filters["ha-filter-devices"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-devices"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-devices>
        <ha-filter-entities
          .type=${"automation"}
          .value=${this._filters["ha-filter-entities"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-entities"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-entities>
        <ha-filter-labels
          .value=${this._filters["ha-filter-labels"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-labels"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-labels>
        <ha-filter-categories
          scope="automation"
          .value=${this._filters["ha-filter-categories"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-categories"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-categories>
        <ha-filter-voice-assistants
          .value=${this._filters["ha-filter-voice-assistants"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-voice-assistants"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-voice-assistants>
        <ha-filter-blueprints
          .type=${"automation"}
          .value=${this._filters["ha-filter-blueprints"]?.value}
          @data-table-filter-changed=${this._filterChanged}
          slot="filter-pane"
          .expanded=${this._expandedFilter === "ha-filter-blueprints"}
          .narrow=${this.narrow}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-blueprints>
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
        <ha-dropdown slot="selection-bar" @wa-select=${this._handleBulkAction}>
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
          <ha-dropdown-item value="enable">
            <ha-svg-icon slot="icon" .path=${mdiToggleSwitch}></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.automation.picker.bulk_actions.enable"
            )}
          </ha-dropdown-item>
          <ha-dropdown-item value="disable">
            <ha-svg-icon
              slot="icon"
              .path=${mdiToggleSwitchOffOutline}
            ></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.automation.picker.bulk_actions.disable"
            )}
          </ha-dropdown-item>
          <wa-divider></wa-divider>
          <ha-dropdown-item value="delete_selected" variant="danger">
            <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.automation.picker.bulk_actions.delete_selected.button"
            )}
          </ha-dropdown-item>
        </ha-dropdown>
        ${
          !this.automations.length
            ? html`<div class="empty" slot="empty">
                <ha-svg-icon .path=${mdiRobotHappy}></ha-svg-icon>
                <h2>
                  ${this._i18n.localize(
                    "ui.panel.config.automation.picker.empty_header"
                  )}
                </h2>
                <p>
                  ${this._i18n.localize(
                    "ui.panel.config.automation.picker.empty_text_1"
                  )}
                </p>
                <p>
                  ${this._i18n.localize(
                    "ui.panel.config.automation.picker.empty_text_2",
                    { user: this._config.user?.name || "Alice" }
                  )}
                </p>
                <ha-button
                  href=${documentationUrl(this._config, "/docs/automation/editor/")}
                  target="_blank"
                  appearance="plain"
                  rel="noreferrer"
                  size="s"
                >
                  ${this._i18n.localize("ui.panel.config.common.learn_more")}
                  <ha-svg-icon slot="end" .path=${mdiOpenInNew}> </ha-svg-icon>
                </ha-button>
              </div>`
            : nothing
        }
        <ha-button slot="fab" id="fab" size="l" @click=${this._createNew}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._i18n.localize(
            "ui.panel.config.automation.picker.add_automation"
          )}
        </ha-button>
        ${renderAddShortcutTooltip(this._ui.enableShortcuts, this._localize, "fab")}
      </hass-tabs-subpage-data-table>
      <ha-dropdown
        id="overflow-menu"
        @wa-select=${this._handleOverflowAction}
        @wa-after-show=${this._overflowMenuOpened}
        @wa-after-hide=${this._overflowMenuClosed}
      >
        <ha-dropdown-item value="show_info">
          <ha-svg-icon .path=${mdiInformationOutline} slot="icon"></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.automation.editor.show_info")}
        </ha-dropdown-item>

        <ha-dropdown-item value="show_settings">
          <ha-svg-icon .path=${mdiCog} slot="icon"></ha-svg-icon>
          ${this._i18n.localize(
            "ui.panel.config.automation.picker.show_settings"
          )}
        </ha-dropdown-item>
        <ha-dropdown-item value="edit_category">
          <ha-svg-icon .path=${mdiTag} slot="icon"></ha-svg-icon>
          ${this._i18n.localize(
            `ui.panel.config.automation.picker.${this._overflowAutomation?.category ? "edit_category" : "assign_category"}`
          )}
        </ha-dropdown-item>
        <ha-dropdown-item value="run_actions">
          <ha-svg-icon .path=${mdiPlay} slot="icon"></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.automation.editor.run")}
        </ha-dropdown-item>
        <ha-dropdown-item value="show_trace">
          <ha-svg-icon .path=${mdiTransitConnection} slot="icon"></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.automation.editor.show_trace")}
        </ha-dropdown-item>
        <wa-divider></wa-divider>
        <ha-dropdown-item value="duplicate">
          <ha-svg-icon .path=${mdiContentDuplicate} slot="icon"></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.automation.picker.duplicate")}
        </ha-dropdown-item>
        <ha-dropdown-item value="toggle">
          <ha-svg-icon
            .path=${
              this._overflowAutomation?.state === "off"
                ? mdiToggleSwitch
                : mdiToggleSwitchOffOutline
            }
            slot="icon"
          ></ha-svg-icon>
          ${
            this._overflowAutomation?.state === "off"
              ? this._i18n.localize("ui.panel.config.automation.editor.enable")
              : this._i18n.localize("ui.panel.config.automation.editor.disable")
          }
        </ha-dropdown-item>
        <ha-dropdown-item value="delete" variant="danger">
          <ha-svg-icon .path=${mdiDelete} slot="icon"></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.automation.picker.delete")}
        </ha-dropdown-item>
      </ha-dropdown>
    `;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (!this.hasUpdated) {
      this._filters = this._storageFilters;
      this._applyLink();
    }
  }

  // Links, like the ones on a device or area page, say in the URL what to
  // show. The router keeps the page open, so a link can land on it.
  private _applyLink() {
    const searchParams = this._filterParams.searchParams();

    const link = searchParams
      ? automationsLinkFromUrl(searchParams)
      : undefined;

    // Shown, but not stored as the user's choice
    if (link) {
      this._tableSettings.showSearch(link.search);
      this._filters = this._keepItems(link.filters);
      this._applyFilters();
    } else if (searchParams?.toString() === "") {
      // Opened again without params, like from the sidebar. Written once the
      // table has seen the URL without params, so it restores what it stored
      this._filters = this._keepItems(this._storageFilters);
      this._applyFilters();
      queueMicrotask(() => this._writeFilters());

      return;
    }

    this._writeFilters();
  }

  // The filters only work out their items again when their value changes, so
  // keep the items of the ones that stay as they are
  private _keepItems(filters: DataTableFilters): DataTableFilters {
    return Object.fromEntries(
      Object.entries(filters).map(([key, filter]) => {
        const current = this._filters[key];

        return [
          key,
          current && deepEqual(filter.value, current.value) ? current : filter,
        ];
      })
    );
  }

  private _writeFilters() {
    this._filterParams.write(automationsFilterQueryParams(this._filters));
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._subscribeCategories();
    }
    // The filtered list holds entity IDs, so also refresh it when automations
    // are added or removed
    if (changedProps.has("_entityReg") || changedProps.has("automations")) {
      this._applyFilters();
    }
  }

  private _filterExpanded(ev) {
    if (ev.detail.expanded) {
      this._expandedFilter = ev.target.localName;
    } else if (this._expandedFilter === ev.target.localName) {
      this._expandedFilter = undefined;
    }
  }

  private _labelClicked = (ev: CustomEvent) => {
    const label = ev.detail.label;
    this._setFilter("ha-filter-labels", {
      value: { ids: [label.label_id] },
      items: undefined,
    });
  };

  private _groupActions = memoizeOne(categoryGroupActions);

  private _areaGroupActions = memoizeOne(areaGroupActions);

  // Enable all and Disable all, for the group's automations that aren't so
  // already
  private _groupToggleItems = (_group: string, rows: DataTableRowData[]) => {
    const disabled = rows
      .filter((row) => row.state === "off")
      .map((row) => row.entity_id);
    const enabled = rows
      .filter((row) => row.state === "on")
      .map((row) => row.entity_id);
    return html`
      ${
        disabled.length
          ? html`<ha-dropdown-item value="enable_all" .data=${disabled}>
              <ha-svg-icon slot="icon" .path=${mdiToggleSwitch}></ha-svg-icon>
              ${this._i18n.localize(
                "ui.panel.config.automation.picker.group_actions.enable_all.button"
              )}
            </ha-dropdown-item>`
          : nothing
      }
      ${
        enabled.length
          ? html`<ha-dropdown-item value="disable_all" .data=${enabled}>
              <ha-svg-icon
                slot="icon"
                .path=${mdiToggleSwitchOffOutline}
              ></ha-svg-icon>
              ${this._i18n.localize(
                "ui.panel.config.automation.picker.group_actions.disable_all.button"
              )}
            </ha-dropdown-item>`
          : nothing
      }
    `;
  };

  // The state groups have no other menu
  private _groupToggleMenu = (group: string, rows: DataTableRowData[]) =>
    rows.some((row) => row.state === "on" || row.state === "off")
      ? html`<ha-dropdown @wa-select=${this._handleGroupToggle}>
          <ha-icon-button
            slot="trigger"
            .label=${this._i18n.localize("ui.common.overflow_menu_for", {
              name: group,
            })}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          ${this._groupToggleItems(group, rows)}
        </ha-dropdown>`
      : nothing;

  private _handleGroupToggle = (
    ev: HaDropdownSelectEvent<string, string[]>
  ) => {
    const { value: action, data: entityIds } = ev.detail.item;
    if (action !== "enable_all" && action !== "disable_all") {
      return;
    }
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        `ui.panel.config.automation.picker.group_actions.${action}.confirm_title`
      ),
      text: this._i18n.localize(
        `ui.panel.config.automation.picker.group_actions.${action}.confirm_text`,
        { count: entityIds.length }
      ),
      confirmText: this._i18n.localize(
        `ui.panel.config.automation.picker.group_actions.${action}.button`
      ),
      dismissText: this._i18n.localize("ui.common.cancel"),
      confirm: () => this._turnOnOff(entityIds, action === "enable_all"),
    });
  };

  private _categoryDeleted = (categoryId: string) => {
    const value = listFilterValue(this._filters["ha-filter-categories"]?.value);

    if (!value?.ids?.includes(categoryId)) {
      return;
    }

    this._setFilter("ha-filter-categories", {
      value: { ...value, ids: value.ids.filter((id) => id !== categoryId) },
      items: undefined,
    });
  };

  private _filterChanged(ev) {
    this._setFilter(ev.target.localName, ev.detail);
  }

  private _setFilter(type: string, filter: DataTableFilter) {
    const filters = { ...this._filters, [type]: filter };

    // A filter also sends the value it was given, once it has found its items.
    // Only a change to what the URL holds is the user's, so a link isn't stored.
    if (
      automationsFilterQueryString(filters) !==
      automationsFilterQueryString(this._filters)
    ) {
      this._storageFilters = { ...this._storageFilters, [type]: filter };
    }

    this._filters = filters;
    this._applyFilters();
    this._writeFilters();
  }

  private _applyFilters() {
    const filters = Object.entries(this._filters);
    let filteredEntityIds = this.automations.map(
      (automation) => automation.entity_id
    );
    for (const [key, filter] of filters) {
      if (
        // these 4 filters actually apply any selected options, and expose
        // the list of automations that match these options as filter.items
        isRelatedItemsFilterUsed(key, filter, [
          "ha-filter-floor-areas",
          "ha-filter-devices",
          "ha-filter-entities",
          "ha-filter-blueprints",
        ])
      ) {
        filteredEntityIds = filteredEntityIds.filter((entityId) =>
          filter.items!.has(entityId)
        );

        // the filters below only expose the selected options (as filter.value);
        // applying the filter must be done here
      } else if (isFilterUsed(key, filter, "ha-filter-categories")) {
        filteredEntityIds = filteredEntityIds.filter((entityId) =>
          matchesListFilter(filter.value, [
            this._entityReg.find((reg) => reg.entity_id === entityId)
              ?.categories.automation,
          ])
        );
      } else if (isFilterUsed(key, filter, "ha-filter-labels")) {
        filteredEntityIds = filteredEntityIds.filter((entityId) =>
          matchesListFilter(
            filter.value,
            this._entityReg.find((reg) => reg.entity_id === entityId)?.labels
          )
        );
      } else if (isFilterUsed(key, filter, "ha-filter-voice-assistants")) {
        filteredEntityIds = filteredEntityIds.filter((entityId) =>
          matchesListFilter(
            filter.value,
            getEntityVoiceAssistantsIds(this._entityReg || [], entityId)
          )
        );
      }
    }
    this._filteredEntityIds = filteredEntityIds;
  }

  private _clearFilter() {
    this._filters = {};
    this._storageFilters = {};
    this._applyFilters();
    this._writeFilters();
  }

  private _handleOverflowAction = (ev: HaDropdownSelectEvent) => {
    const action = ev.detail.item.value;

    if (!action || !this._overflowAutomation) {
      return;
    }

    switch (action) {
      case "show_info":
        this._showInfo(this._overflowAutomation);
        break;
      case "show_settings":
        this._showSettings(this._overflowAutomation);
        break;
      case "edit_category":
        this._editCategory(this._overflowAutomation);
        break;
      case "run_actions":
        this._runActions(this._overflowAutomation);
        break;
      case "show_trace":
        this._showTrace(this._overflowAutomation);
        break;
      case "toggle":
        this._toggle(this._overflowAutomation);
        break;
      case "delete":
        this._deleteConfirm(this._overflowAutomation);
        break;
      case "duplicate":
        this._duplicate(this._overflowAutomation);
        break;
    }
  };

  private _showInfo = (automation: AutomationItem) => {
    fireEvent(this, "hass-more-info", {
      entityId: automation.entity_id,
    });
  };

  private _showSettings = (automation: AutomationItem) => {
    fireEvent(this, "hass-more-info", {
      entityId: automation.entity_id,
      view: "settings",
    });
  };

  private _runActions = (automation: AutomationItem) => {
    triggerAutomationActions(this._api.callService, automation.entity_id);
  };

  private _editCategory = (automation: AutomationItem) => {
    const entityReg = this._entityReg.find(
      (reg) => reg.entity_id === automation.entity_id
    );
    if (!entityReg) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.automation.picker.no_category_support"
        ),
        text: this._i18n.localize(
          "ui.panel.config.automation.picker.no_category_entity_reg"
        ),
      });
      return;
    }
    showAssignCategoryDialog(this, {
      scope: "automation",
      entityReg,
    });
  };

  private _showTrace = (automation: AutomationItem) => {
    if (!automation.attributes.id) {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.automation.picker.traces_not_available"
        ),
      });
      return;
    }
    navigate(
      `/config/automation/trace/${encodeURIComponent(automation.attributes.id)}`
    );
  };

  private _handleSwitchToggle = (ev: Event) => {
    const automation = (
      ev.currentTarget as HaSwitch & { automation: AutomationItem }
    ).automation;
    this._toggle(automation);
  };

  private _toggle = async (automation: AutomationItem): Promise<void> => {
    const service = automation.state === "off" ? "turn_on" : "turn_off";
    await this._api.callService("automation", service, {
      entity_id: automation.entity_id,
    });
  };

  private _deleteConfirm = async (automation: AutomationItem) => {
    showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.automation.picker.delete_confirm_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.automation.picker.delete_confirm_text",
        { name: automation.name }
      ),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      confirm: () => this._delete(automation),
      destructive: true,
    });
  };

  private async _delete(automation: AutomationItem) {
    try {
      await deleteAutomation(this._api.callApi, automation.attributes.id!);
      this._selected = this._selected.filter(
        (entityId) => entityId !== automation.entity_id
      );
    } catch (err: any) {
      await showAlertDialog(this, {
        text:
          err.status_code === 400
            ? this._i18n.localize(
                "ui.panel.config.automation.editor.load_error_not_deletable"
              )
            : this._i18n.localize(
                "ui.panel.config.automation.editor.load_error_unknown",
                { err_no: err.status_code }
              ),
      });
    }
  }

  private _deleteSelected = () => {
    // Only rows with an entity registry entry are selectable, so every selected
    // automation has an ID. The backend still refuses the ones that aren't
    // stored in automations.yaml, those end up in the failure alert.
    const automations = this.automations.filter((automation) =>
      this._selected.includes(automation.entity_id)
    );
    let failedCount = 0;

    showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.automation.picker.bulk_actions.delete_selected.confirm_title"
      ),
      text: this._i18n.localize(
        "ui.panel.config.automation.picker.bulk_actions.delete_selected.confirm_text",
        { count: automations.length }
      ),
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
      action: async () => {
        const results = await Promise.allSettled(
          automations.map((automation) =>
            deleteAutomation(this._api.callApi, automation.attributes.id!)
          )
        );
        failedCount = rejectedItems(results).length;
        this._dataTable.clearSelection();
      },
    }).then((confirmed) => {
      if (confirmed && failedCount) {
        showAlertDialog(this, {
          title: this._i18n.localize(
            "ui.panel.config.automation.picker.bulk_actions.delete_selected.failed_title"
          ),
          text: this._i18n.localize(
            "ui.panel.config.automation.picker.bulk_actions.delete_selected.failed",
            { count: failedCount }
          ),
        });
      }
    });
  };

  private _duplicate = async (automation: AutomationItem) => {
    try {
      const config = await fetchAutomationFileConfig(
        this._api.callApi,
        automation.attributes.id!
      );
      duplicateAutomation(config);
    } catch (err: any) {
      if (err.status_code === 404) {
        const response = await getAutomationStateConfig(
          this._api.callWS,
          automation.entity_id
        );
        duplicateAutomation(response.config);
        return;
      }
      await showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.automation.editor.load_error_unknown",
          { err_no: err.status_code }
        ),
      });
    }
  };

  private _showHelp() {
    showAlertDialog(this, {
      title: this._i18n.localize("ui.panel.config.automation.caption"),
      text: html`
        ${this._i18n.localize("ui.panel.config.automation.picker.introduction")}
        <p>
          <a
            href=${documentationUrl(this._config, "/docs/automation/editor/")}
            target="_blank"
            rel="noreferrer"
          >
            ${this._i18n.localize(
              "ui.panel.config.automation.picker.learn_more"
            )}
          </a>
        </p>
      `,
    });
  }

  private _handleRowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    const automation = this.automations.find(
      (a) => a.entity_id === ev.detail.id
    );

    if (automation?.attributes.id) {
      navigate(
        `/config/automation/edit/${encodeURIComponent(automation.attributes.id)}`
      );
    } else {
      navigate(`/config/automation/show/${encodeURIComponent(ev.detail.id)}`);
    }
  }

  private _handleSelectionChanged(
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void {
    this._selected = ev.detail.value;
  }

  private _createNew() {
    if (isComponentLoaded(this._config.config, "blueprint")) {
      showNewAutomationDialog(this, { mode: "automation" });
    } else {
      navigate("/config/automation/edit/new");
    }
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
          categories: { automation: category },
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

  private _handleBulkLabel = (ev) => {
    ev.preventDefault(); // keep menu open
    const item = ev.detail.item;
    const value = item.value;
    if (value === "label_create") {
      this._bulkCreateLabel();
      return;
    }

    if (value?.startsWith("label_")) {
      const action = item.action;
      this._bulkLabel(value.substring(6), action);
    }
  };

  private async _bulkLabel(label: string, action: "add" | "remove") {
    const promises: Promise<UpdateEntityRegistryEntryResult>[] = [];
    this._selected.forEach((entityId) => {
      promises.push(
        updateEntityRegistryEntry(this._api.callWS, entityId, {
          labels:
            action === "add"
              ? this._entities[entityId].labels.concat(label)
              : this._entities[entityId].labels.filter((lbl) => lbl !== label),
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

  private _handleBulkArea = (ev) => {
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

  private _bulkCreateArea = async () => {
    showAreaRegistryDetailDialog(this, {
      createEntry: async (values) => {
        const area = await createAreaRegistryEntry(this._api, values);
        this._bulkAddArea(area.area_id);
        return area;
      },
    });
  };

  private async _turnOnOff(entityIds: string[], turnOn: boolean) {
    const result = await Promise.allSettled(
      entityIds.map((entityId) =>
        turnOnOffEntity(this._api.callService, entityId, turnOn)
      )
    );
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

  private _bulkCreateCategory = async () => {
    showCategoryRegistryDetailDialog(this, {
      scope: "automation",
      createEntry: async (values) => {
        const category = await createCategoryRegistryEntry(
          this._api.callWS,
          "automation",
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
          this._entities[entityId]?.labels.includes(label.label_id)
        );
        const partial =
          !selected &&
          this._selected.some((entityId) =>
            this._entities[entityId]?.labels.includes(label.label_id)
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
    html`${Object.values(this._areas).map(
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
        ${this._i18n.localize(
          "ui.panel.config.devices.picker.bulk_actions.no_area"
        )}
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

    if (value === "enable") {
      this._turnOnOff(this._selected, true);
      return;
    }
    if (value === "disable") {
      this._turnOnOff(this._selected, false);
      return;
    }
    if (value === "delete_selected") {
      this._deleteSelected();
      return;
    }

    if (value.startsWith("category_")) {
      if (value === "category_create") {
        this._bulkCreateCategory();
        return;
      }
      if (value === "category_none") {
        this._bulkAddCategory(null);
        return;
      }

      this._bulkAddCategory(value.substring(9));
      return;
    }

    if (value.startsWith("label_")) {
      if (value === "label_create") {
        this._bulkCreateLabel();
        return;
      }

      const action = item.action;
      this._bulkLabel(value.substring(6), action);
      return;
    }

    if (value.startsWith("area_")) {
      if (value === "area_create") {
        this._bulkCreateArea();
        return;
      }
      if (value === "area_none") {
        this._bulkAddArea(null);
        return;
      }

      this._bulkAddArea(value.substring(5));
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
          height: 100%;
        }
        hass-tabs-subpage-data-table {
          --data-table-row-height: 60px;
        }
        hass-tabs-subpage-data-table.narrow {
          --data-table-row-height: 72px;
        }
        .empty {
          --mdc-icon-size: 80px;
          max-width: 500px;
        }
        .empty ha-button {
          --mdc-icon-size: 24px;
        }
        .empty h2 {
          margin-block: var(--ha-space-5);
          font-family: var(--ha-font-family-heading);
          font-size: var(--ha-font-size-3xl);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          white-space: normal;
          overflow: visible;
        }
        ha-assist-chip {
          --ha-assist-chip-container-shape: 10px;
        }
        ha-dropdown::part(menu),
        ha-dropdown::part(submenu) {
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
    "ha-automation-picker": HaAutomationPicker;
  }
}
