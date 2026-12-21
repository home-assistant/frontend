import { ResizeController } from "@lit-labs/observers/resize-controller";
import type { ContextType } from "@lit/context";
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiFilterVariant,
  mdiMenuDown,
  mdiTableCog,
} from "@mdi/js";
import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import { dump } from "js-yaml";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { QueryParamsController } from "../../../../common/controllers/query-params-controller";
import { consume } from "../../../../common/decorators/consume";
import { storage } from "../../../../common/decorators/storage";
import type {
  HASSDomEvent,
  HASSDomTargetEvent,
} from "../../../../common/dom/fire_event";
import { computeAreaName } from "../../../../common/entity/compute_area_name";
import {
  computeDeviceName,
  computeDeviceNameDisplay,
} from "../../../../common/entity/compute_device_name";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { stringCompare } from "../../../../common/string/compare";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { debounce } from "../../../../common/util/debounce";
import {
  toolsStateParamsFromView,
  toolsStateQueryParamConfig,
  toolsStateViewFromUrl,
  type ToolsStateSidebarView,
  type ToolsStateSort,
  type ToolsStateView,
} from "../../../../common/url/tools-state-query-params";
import "../../../../components/chips/ha-assist-chip";
import type {
  ColumnWidthsChangedEvent,
  DataTableColumnWidths,
  SortingChangedEvent,
} from "../../../../components/data-table/ha-data-table";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-filter-device-classes";
import "../../../../components/ha-filter-devices";
import "../../../../components/ha-filter-domains";
import "../../../../components/ha-filter-entities";
import "../../../../components/ha-filter-floor-areas";
import "../../../../components/ha-filter-integrations";
import "../../../../components/ha-filter-labels";
import "../../../../components/ha-filter-pane";
import "../../../../components/ha-filter-pane-chip";
import "../../../../components/ha-filter-states";
import type { FilterStateOption } from "../../../../components/ha-filter-states";
import "../../../../components/ha-snap-bottom-sheet";
import "../../../../components/ha-split-panel";
import type { HaSplitPanel } from "../../../../components/ha-split-panel";
import "../../../../components/ha-svg-icon";
import "../../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../../components/input/ha-input-search";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
  labelsContext,
  registriesContext,
  statesContext,
} from "../../../../data/context";
import {
  countActiveFilters,
  hasFilterSelection,
  type DataTableFiltersValues,
} from "../../../../data/data_table_filters";
import { computeDeviceClassName } from "../../../../data/entity/device_class";
import {
  fetchEntitySourcesWithCache,
  type EntitySources,
} from "../../../../data/entity/entity_sources";
import { domainToName } from "../../../../data/integration";
import type { LabelRegistryEntry } from "../../../../data/label/label_registry";
import { haStyle } from "../../../../resources/styles";
import "./tools-state-filter-attribute";
import {
  entityArea,
  entityDevice,
  entityFloor,
  entitySearchText,
  filterStates,
  hasStatesFilter,
  searchIds,
  type StatesFilterContext,
} from "./tools-state-filter";
import {
  STATE_LIST_SORT_COLUMNS,
  stateListColumnShown,
  type StateRow,
  type ToolsStateList,
} from "./tools-state-list";
import "./tools-state-sidebar";
import type { ToolsStateSidebar } from "./tools-state-sidebar";

const TIMESTAMP_STATE = /^\d{4}-\d{2}-\d{2}/;

// The filter pane's width, as on the entities page
const FILTER_PANE_WIDTH = 250;

// The table keeps at least this much room before the filter pane folds away,
// the same width the entities page shows its pane from
const MIN_TABLE_WIDTH = 750;

// While a search or filter is active, state changes refresh the rows at most
// this often, so a busy home doesn't keep the page busy
const STATES_REFRESH_INTERVAL = 1000;

const SEARCH_DEBOUNCE = 150;

// In percent of the space beside the filters, so the table keeps most of it
const DEFAULT_SIDEBAR_WIDTH = 30;

const DEFAULT_SORT: ToolsStateSort = { column: "entityId", direction: "asc" };

// The key was used before with `{ direction: null }` for no sort, and a saved
// column may have been removed since
const savedSort = (sort: ToolsStateSort | undefined): ToolsStateSort =>
  sort?.direction &&
  STATE_LIST_SORT_COLUMNS.some((column) => column.id === sort.column)
    ? sort
    : DEFAULT_SORT;

/** A state attribute's value, as parsed from Home Assistant's JSON */
type AttributeValue = HassEntityState["attributes"][string];

// As in the original tool, a list of plain values stays on one line, so long
// lists like effects don't fill the table. Anything nested is YAML under its key
const attributeValueText = (value: AttributeValue): string =>
  Array.isArray(value) && !value.some((item) => item instanceof Object)
    ? value.join(", ")
    : value instanceof Object
      ? `\n${dump(value).trimEnd().replace(/^/gm, "  ")}`
      : String(value);

const attributesText = (stateObj: HassEntityState): string =>
  Object.entries(stateObj.attributes)
    .map(([key, value]) => `${key}: ${attributeValueText(value)}`)
    .join("\n");

@customElement("tools-state")
class HaPanelDevState extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @state()
  @consume({ context: statesContext, subscribe: true })
  private _states!: ContextType<typeof statesContext>;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: labelsContext, subscribe: true })
  private _labels?: LabelRegistryEntry[];

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @storage({ key: "devToolsStatesHiddenColumns", state: true })
  private _hiddenColumns?: string[];

  @storage({ key: "devToolsStatesColumnOrder", state: true })
  private _columnOrder?: string[];

  @storage({ key: "devToolsStatesColumnWidths", state: true })
  private _columnWidths?: DataTableColumnWidths;

  // What the user last picked comes back on a refresh; a link shows its own
  // values without storing them

  @storage({ key: "devToolsStatesSort", state: false, subscribe: false })
  private _storedSort: ToolsStateSort = DEFAULT_SORT;

  @storage({ key: "devToolsStatesFilters", state: false, subscribe: false })
  private _storedFilters: DataTableFiltersValues = {};

  @storage({ key: "devToolsStatesSearch", state: false, subscribe: false })
  private _storedSearch = "";

  @storage({ key: "devToolsStatesOpen", state: false, subscribe: false })
  private _storedOpen = "";

  @storage({ key: "devToolsStatesSidebarView", state: false, subscribe: false })
  private _storedSidebarView: ToolsStateSidebarView = "details";

  @storage({
    key: "devToolsStatesSidebarWidth",
    state: false,
    subscribe: false,
  })
  private _storedSidebarWidth = DEFAULT_SIDEBAR_WIDTH;

  @storage({ key: "devToolsStatesShowFilters", state: false, subscribe: false })
  private _storedShowFilters = false;

  @storage({ key: "devToolsStatesExpandedFilter", state: true })
  private _expandedFilter?: string;

  @state() private _sort: ToolsStateSort = DEFAULT_SORT;

  /** What the search box holds; the search itself follows it debounced. */
  @state() private _searchInput = "";

  @state() private _search = "";

  @state() private _filters: DataTableFiltersValues = {};

  @state() private _showFilters = false;

  // Shows the pane even when it leaves the table narrow, until the sidebar
  // closes
  @state() private _filtersUnfolded = false;

  @state() private _openEntityId?: string;

  @state() private _sidebarView: ToolsStateSidebarView = "details";

  @state() private _sidebarWidth = DEFAULT_SIDEBAR_WIDTH;

  // Whether Set state has unsaved changes, which a swipe on the phone sheet
  // would drop without asking
  @state() private _sidebarDirty = false;

  // The phone sheet's height once it settles, which the table keeps clear
  @state() private _sheetHeight?: number;

  @state() private _entitySources?: EntitySources;

  /** The states the rows are built from, refreshed less often while searching */
  @state() private _shownStates?: HassEntityStates;

  @query("tools-state-list") private _list?: ToolsStateList;

  @query("tools-state-sidebar") private _sidebar?: ToolsStateSidebar;

  private _lastStatesRefresh = 0;

  private _statesRefreshTimeout?: number;

  // Whether the page shows a link's view, which isn't saved. Its URL keeps the
  // sort then, so it never becomes bare and a refresh doesn't bring back the
  // saved view instead.
  private _linked = false;

  private _width = new ResizeController(this, {
    callback: (entries) => entries[0]?.contentRect.width,
  });

  private _queryParams = new QueryParamsController(
    this,
    toolsStateQueryParamConfig,
    {
      enabled: () => true,
      navigated: () => this._applyView(this._urlView()),
    }
  );

  private _applySearch = debounce(
    (search: string) => this._setSearch(search),
    SEARCH_DEBOUNCE
  );

  // Untyped, as it also checks private state
  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);

    if (!this.hasUpdated) {
      this._applyView(this._urlView());
    }

    if (changedProps.has("_states")) {
      this._refreshStates();
    }

    // The layout swaps the sidebar for a new one, which loads Set state again
    if (changedProps.has("narrow")) {
      this._sidebarDirty = false;
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();

    // The page is cached, and entities may have been added since. Leaving
    // cancelled any pending refresh of the shown states.
    if (this.hasUpdated) {
      this._fetchEntitySources();
      this._refreshStates();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._statesRefreshTimeout);
    this._statesRefreshTimeout = undefined;
  }

  protected firstUpdated(changedProps: PropertyValues<this>): void {
    super.firstUpdated(changedProps);
    // The filters label themselves with keys from the config panel
    this._i18n.loadFragmentTranslation("config");
    this._fetchEntitySources();
  }

  private _fetchEntitySources() {
    fetchEntitySourcesWithCache(this._api.callWS, this._states).then(
      (sources) => {
        this._entitySources = sources;
      }
    );
  }

  private _refreshStates() {
    const active = !!this._search.trim() || hasStatesFilter(this._filters);

    const wait =
      STATES_REFRESH_INTERVAL - (Date.now() - this._lastStatesRefresh);

    if (!active || wait <= 0 || !this._shownStates) {
      clearTimeout(this._statesRefreshTimeout);
      this._statesRefreshTimeout = undefined;
      this._shownStates = this._states;
      this._lastStatesRefresh = Date.now();
      return;
    }

    this._statesRefreshTimeout ??= window.setTimeout(() => {
      this._statesRefreshTimeout = undefined;
      this._shownStates = this._states;
      this._lastStatesRefresh = Date.now();
    }, wait);
  }

  private _urlView(): ToolsStateView | undefined {
    const searchParams = this._queryParams.searchParams();

    return searchParams ? toolsStateViewFromUrl(searchParams) : undefined;
  }

  private _applyView(view: ToolsStateView | undefined) {
    // A link's sort that isn't a column keeps the one picked before, as in the
    // data tables
    const linkedSort = STATE_LIST_SORT_COLUMNS.some(
      (column) => column.id === view?.sort?.column
    )
      ? view?.sort
      : undefined;

    const shown: Required<Omit<ToolsStateView, "open">> &
      Pick<ToolsStateView, "open"> = view
      ? {
          search: view.search,
          filters: view.filters,
          open: view.open,
          view: view.view ?? "details",
          sort: linkedSort ?? savedSort(this._storedSort),
          sidebar: view.sidebar ?? this._storedSidebarWidth,
          showFilters: view.showFilters ?? false,
        }
      : {
          search: this._storedSearch,
          filters: this._storedFilters,
          open: this._storedOpen || undefined,
          view: this._storedSidebarView,
          sort: savedSort(this._storedSort),
          sidebar: this._storedSidebarWidth,
          showFilters: this._storedShowFilters,
        };

    this._linked = view !== undefined;
    this._applySearch.cancel();
    this._search = shown.search;
    this._searchInput = shown.search;
    this._filters = shown.filters;
    this._openEntityId = shown.open;
    this._sidebarView = shown.view;
    this._sort = shown.sort;
    this._sidebarWidth = shown.sidebar;
    this._showFilters = shown.showFilters;

    // As the data tables do, the URL is only written once something changes
  }

  // Defaults stay out, so the URL only holds what was picked. A default that
  // differs from what's saved stays in, as a refresh would bring the saved one
  // back otherwise
  private _writeUrl(debounced = false) {
    const isDefaultSort = (sort: ToolsStateSort) =>
      sort.column === DEFAULT_SORT.column &&
      sort.direction === DEFAULT_SORT.direction;

    const isDefaultWidth = (width: number) =>
      Math.round(width) === DEFAULT_SIDEBAR_WIDTH;

    this._queryParams.write(
      toolsStateParamsFromView({
        search: this._search,
        filters: this._filters,
        open: this._openEntityId,
        view: this._sidebarView,
        sort:
          !this._linked &&
          isDefaultSort(this._sort) &&
          isDefaultSort(savedSort(this._storedSort))
            ? undefined
            : this._sort,
        sidebar:
          isDefaultWidth(this._sidebarWidth) &&
          isDefaultWidth(this._storedSidebarWidth)
            ? undefined
            : this._sidebarWidth,
        showFilters: this._showFilters,
      }),
      debounced
    );
  }

  private _filterContext = memoizeOne(
    (
      registries: ContextType<typeof registriesContext>,
      entitySources: EntitySources | undefined,
      labels: LabelRegistryEntry[] | undefined,
      formatters: ContextType<typeof formattersContext>,
      localize: LocalizeFunc
    ): StatesFilterContext => ({
      registries,
      entitySources,
      labels: Object.fromEntries(
        (labels ?? []).map((label) => [label.label_id, label])
      ),
      domainName: (domain) => domainToName(localize, domain),
      entityName: (stateObj) => formatters.formatEntityName(stateObj),
      stateName: (stateObj) => formatters.formatEntityState(stateObj),
      deviceClassName: (stateObj) =>
        typeof stateObj.attributes.device_class === "string"
          ? computeDeviceClassName(
              localize,
              computeDomain(stateObj.entity_id),
              stateObj.attributes.device_class
            )
          : undefined,
      deviceName: (device) => computeDeviceNameDisplay(device, localize),
    })
  );

  // A new cache whenever what the texts are made of changes. A state object
  // is replaced on every change, so only changed entities are worked out again
  private _searchTexts = memoizeOne(
    (_context: StatesFilterContext) => new WeakMap<HassEntityState, string>()
  );

  private _attributeTexts = new WeakMap<HassEntityState, string>();

  private _visibleIds = memoizeOne(filterStates);

  private _searchedIds = memoizeOne(
    (
      ids: string[],
      search: string,
      states: HassEntityStates,
      context: StatesFilterContext
    ): string[] => {
      const cache = this._searchTexts(context);
      const formatters = this._formatters;

      return searchIds(ids, search, (entityId) => {
        const stateObj = states[entityId];
        let text = cache.get(stateObj);

        if (text === undefined) {
          text = entitySearchText(stateObj, {
            ...context,
            attributeName: formatters.formatEntityAttributeName,
            attributeValue: formatters.formatEntityAttributeValue,
          });
          cache.set(stateObj, text);
        }

        return text;
      });
    }
  );

  private _rows(): StateRow[] {
    const states = this._shownStates ?? this._states;

    const context = this._filterContext(
      this._registries,
      this._entitySources,
      this._labels,
      this._formatters,
      this._i18n.localize
    );

    return this._buildRows(
      this._searchedIds(
        this._visibleIds(states, this._filters, context),
        this._search,
        states,
        context
      ),
      states,
      context,
      this._formatters,
      this._deviceColumnShown(),
      stateListColumnShown("attributes", this._hiddenColumns, this._columnOrder)
    );
  }

  // Names leave out the device only when the Device column is beside them
  private _deviceColumnShown(): boolean {
    return (
      !this.narrow &&
      stateListColumnShown("device", this._hiddenColumns, this._columnOrder)
    );
  }

  // A new cache whenever what rows are made of changes. A state object is
  // replaced on every change, so a refresh only builds the changed rows
  private _rowCache = memoizeOne(
    (
      _context: StatesFilterContext,
      _formatters: ContextType<typeof formattersContext>,
      _deviceColumnShown: boolean,
      _attributesShown: boolean
    ) => new WeakMap<HassEntityState, StateRow>()
  );

  private _buildRows = memoizeOne(
    (
      ids: string[],
      states: HassEntityStates,
      context: StatesFilterContext,
      formatters: ContextType<typeof formattersContext>,
      deviceColumnShown: boolean,
      attributesShown: boolean
    ): StateRow[] => {
      const { registries, entitySources, labels } = context;

      const cache = this._rowCache(
        context,
        formatters,
        deviceColumnShown,
        attributesShown
      );

      return ids.map((entityId) => {
        const stateObj = states[entityId];
        let row = cache.get(stateObj);

        if (!row) {
          const entry = registries.entities[entityId];
          const device = entityDevice(entityId, registries);
          const area = entityArea(entityId, registries);
          const domain = computeDomain(entityId);

          const integration =
            entry?.platform ?? entitySources?.[entityId]?.domain;

          const labelEntries = (entry?.labels ?? [])
            .map((labelId) => labels?.[labelId])
            .filter((label): label is LabelRegistryEntry => !!label)
            .sort((a, b) => stringCompare(a.name, b.name));
          const deviceClass = stateObj.attributes.device_class;

          row = {
            id: entityId,
            name: formatters.formatEntityName(
              stateObj,
              deviceColumnShown ? { type: "entity" } : undefined
            ),
            state: stateObj.state,
            stateTranslated: formatters.formatEntityState(stateObj),
            device: device ? computeDeviceName(device) : undefined,
            area: area ? computeAreaName(area) : undefined,
            floor: entityFloor(entityId, registries)?.name,
            domain: context.domainName?.(domain) ?? domain,
            integration: integration
              ? (context.domainName?.(integration) ?? integration)
              : undefined,
            deviceClass:
              typeof deviceClass === "string"
                ? computeDeviceClassName(
                    this._i18n.localize,
                    domain,
                    deviceClass
                  )
                : undefined,
            unit: stateObj.attributes.unit_of_measurement,
            lastChanged: stateObj.last_changed,
            lastUpdated: stateObj.last_updated,
            labelNames:
              labelEntries.map((label) => label.name).join(", ") || undefined,
            labels: labelEntries.length ? labelEntries : undefined,
            attributes: attributesShown
              ? this._attributesText(stateObj)
              : undefined,
          };
          cache.set(stateObj, row);
        }

        return row;
      });
    }
  );

  private _attributesText(stateObj: HassEntityState): string {
    let text = this._attributeTexts.get(stateObj);

    if (text === undefined) {
      text = attributesText(stateObj);
      this._attributeTexts.set(stateObj, text);
    }

    return text;
  }

  // Translated states by state object, so only changed entities are worked
  // out again
  private _stateLabels = memoizeOne(
    (_formatters: ContextType<typeof formattersContext>) =>
      new WeakMap<HassEntityState, string>()
  );

  // Readings like numbers and timestamps would bury the shared states, and the
  // search finds them. One raw state reads differently by domain, like on as
  // On or Open, so the label is the most used one and the others are keywords
  private _stateOptions = memoizeOne(
    (
      states: HassEntityStates,
      formatters: ContextType<typeof formattersContext>
    ): FilterStateOption[] => {
      const counts = new Map<string, Map<string, number>>();
      const labels = this._stateLabels(formatters);

      for (const stateObj of Object.values(states)) {
        const value = stateObj.state;

        if (
          value === "" ||
          !Number.isNaN(Number(value)) ||
          TIMESTAMP_STATE.test(value)
        ) {
          continue;
        }

        const translations = counts.get(value) ?? new Map<string, number>();
        let translated = labels.get(stateObj);

        if (translated === undefined) {
          translated = formatters.formatEntityState(stateObj);
          labels.set(stateObj, translated);
        }

        translations.set(translated, (translations.get(translated) ?? 0) + 1);
        counts.set(value, translations);
      }

      const total = (translations: Map<string, number>) =>
        [...translations.values()].reduce((sum, count) => sum + count, 0);

      return [...counts]
        .sort(
          ([a, countsA], [b, countsB]) =>
            total(countsB) - total(countsA) || a.localeCompare(b)
        )
        .map(([value, translations]) => {
          const [label, ...keywords] = [...translations]
            .sort(([, countA], [, countB]) => countB - countA)
            .map(([translated]) => translated);

          return {
            value,
            label,
            description: label === value ? undefined : value,
            keywords,
          };
        });
    }
  );

  protected render() {
    const localize = this._i18n.localize;
    const rows = this._rows();
    const filterCount = countActiveFilters(Object.values(this._filters));
    const openEntityId = this._openEntityId;
    const sidebarBeside = !!openEntityId && !this.narrow;

    // The table's width with the pane and the sidebar beside it
    const width = this._width.value;

    const tableWidth =
      sidebarBeside && width
        ? ((width - FILTER_PANE_WIDTH) * (100 - this._sidebarWidth)) / 100
        : Infinity;

    const paneShown =
      this._showFilters &&
      (this.narrow || tableWidth >= MIN_TABLE_WIDTH || this._filtersUnfolded);

    const filterChip =
      !paneShown || this.narrow
        ? html`<ha-filter-pane-chip
            .label=${localize("ui.components.subpage-data-table.filters")}
            .path=${mdiFilterVariant}
            .count=${filterCount}
            .active=${filterCount > 0}
            @click=${this._toggleFilters}
          ></ha-filter-pane-chip>`
        : nothing;

    const searchBar = html`<ha-input-search
      appearance="outlined"
      .placeholder=${localize("ui.panel.config.tools.tabs.states.search")}
      .value=${this._searchInput}
      @input=${this._searchChanged}
      @blur=${this._flushUrl}
    ></ha-input-search>`;

    const settingsChip = html`<ha-assist-chip
      class="icon-chip"
      .title=${localize("ui.components.subpage-data-table.settings")}
      @click=${this._openSettings}
    >
      <ha-svg-icon slot="icon" .path=${mdiTableCog}></ha-svg-icon>
    </ha-assist-chip>`;

    const filters = this._renderFilters();

    const table = html`
      ${
        this.narrow
          ? html`<div class="search-toolbar">${searchBar}</div>`
          : html`<div class="table-header">
              ${filterChip}${searchBar}${this._renderSortMenu()}${settingsChip}
            </div>`
      }
      <tools-state-list
        class=${openEntityId && this.narrow ? "under-sheet" : ""}
        style=${styleMap({
          "--tools-state-sheet-height":
            this._sheetHeight === undefined
              ? undefined
              : `${this._sheetHeight}px`,
        })}
        .rows=${rows}
        .narrow=${this.narrow}
        .hiddenColumns=${this._hiddenColumns}
        .columnOrder=${this._columnOrder}
        .columnWidths=${this._columnWidths}
        .openEntityId=${openEntityId}
        .sortColumn=${this._sort.column}
        .sortDirection=${this._sort.direction}
        @tools-state-open=${this._openFromRow}
        @tools-state-columns-changed=${this._columnsChanged}
        @column-widths-changed=${this._columnWidthsChanged}
        @sorting-changed=${this._sortingChanged}
      >
        ${
          this.narrow
            ? html`<div slot="narrow-toolbar" class="narrow-toolbar">
                ${filterChip}
                <span class="spacer"></span>
                ${this._renderSortMenu()}${settingsChip}
              </div>`
            : nothing
        }
      </tools-state-list>
    `;

    const sidebar = openEntityId
      ? html`<tools-state-sidebar
          .entityId=${openEntityId}
          .view=${this._sidebarView}
          @tools-state-sidebar-close=${this._closeSidebar}
          @tools-state-sidebar-view-changed=${this._sidebarViewChanged}
          @tools-state-sidebar-dirty-changed=${this._sidebarDirtyChanged}
        ></tools-state-sidebar>`
      : nothing;

    return html`
      <div class="main">
        ${
          paneShown
            ? html`<ha-filter-pane
                .narrow=${this.narrow}
                .count=${filterCount}
                .resultCount=${rows.length}
                @close-filter-pane=${this._closeFilters}
                @clear-filter=${this._clearFilters}
              >
                ${filters}
              </ha-filter-pane>`
            : html`<div hidden>${filters}</div>`
        }
        <div class="content-column">
          <!-- Always there, so opening the sidebar keeps the same table and its
               scroll position; without the sidebar the table takes it all -->
          <ha-split-panel
            class=${sidebarBeside ? "" : "closed"}
            .disabled=${!sidebarBeside}
            .position=${sidebarBeside ? 100 - this._sidebarWidth : 100}
            .defaultPosition=${100 - DEFAULT_SIDEBAR_WIDTH}
            @wa-reposition=${this._sidebarResized}
          >
            <div slot="start" class="table-pane">${table}</div>
            <div slot="end" class="sidebar-pane">
              ${sidebarBeside ? sidebar : nothing}
            </div>
          </ha-split-panel>
        </div>
      </div>
      ${
        openEntityId && this.narrow
          ? html`<ha-snap-bottom-sheet
              .dismissable=${!this._sidebarDirty}
              .label=${localize("ui.panel.config.tools.tabs.states.title")}
              @bottom-sheet-closed=${this._closeSidebar}
              @bottom-sheet-resized=${this._sheetResized}
            >
              ${sidebar}
            </ha-snap-bottom-sheet>`
          : nothing
      }
    `;
  }

  // Kept in the DOM while the pane is closed, so the filters keep their values
  private _renderFilters() {
    const localize = this._i18n.localize;

    return html`
      <ha-filter-floor-areas
        type="entity"
        no-lookup
        allow-patterns
        .value=${this._filters["ha-filter-floor-areas"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-floor-areas"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-floor-areas>
      <ha-filter-devices
        type="entity"
        no-lookup
        allow-patterns
        .value=${this._filters["ha-filter-devices"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-devices"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-devices>
      <ha-filter-entities
        allow-patterns
        .value=${this._filters["ha-filter-entities"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-entities"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-entities>
      <ha-filter-device-classes
        allow-patterns
        .label=${localize("ui.panel.config.entities.picker.headers.device_class")}
        .value=${this._filters["ha-filter-device-classes"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-device-classes"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-device-classes>
      <ha-filter-domains
        allow-patterns
        .value=${this._filters["ha-filter-domains"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-domains"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-domains>
      <ha-filter-integrations
        allow-patterns
        .value=${this._filters["ha-filter-integrations"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-integrations"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-integrations>
      <ha-filter-labels
        allow-patterns
        .value=${this._filters["ha-filter-labels"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-labels"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-labels>
      <ha-filter-states
        allow-patterns
        .label=${localize("ui.panel.config.tools.tabs.states.state")}
        .value=${this._filters["ha-filter-states"]}
        .states=${this._stateOptions(
          this._shownStates ?? this._states,
          this._formatters
        )}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-states"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-states>
      <tools-state-filter-attribute
        .value=${this._filters["tools-state-filter-attribute"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "tools-state-filter-attribute"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></tools-state-filter-attribute>
    `;
  }

  // Every column, also on phones, as in the data tables
  private _renderSortMenu() {
    const localize = this._i18n.localize;
    const sortColumn = this._sort.column;

    const sorted = STATE_LIST_SORT_COLUMNS.find(
      (column) => column.id === sortColumn
    );

    const sortLabel = sorted ? ` ${localize(sorted.label)}` : "";

    return html`<ha-dropdown @wa-select=${this._sortBySelected}>
      <ha-assist-chip
        slot="trigger"
        .label=${localize("ui.components.subpage-data-table.sort_by", {
          sortColumn: sortLabel,
        })}
      >
        <ha-svg-icon slot="trailing-icon" .path=${mdiMenuDown}></ha-svg-icon>
      </ha-assist-chip>
      ${STATE_LIST_SORT_COLUMNS.map(
        (column) =>
          html`<ha-dropdown-item
            .value=${column.id}
            .selected=${column.id === sortColumn}
          >
            ${
              column.id === sortColumn
                ? html`<ha-svg-icon
                    slot="details"
                    .path=${
                      this._sort.direction === "desc"
                        ? mdiArrowDown
                        : mdiArrowUp
                    }
                  ></ha-svg-icon>`
                : nothing
            }
            ${localize(column.label)}
          </ha-dropdown-item>`
      )}
    </ha-dropdown>`;
  }

  private _searchChanged(ev: HASSDomTargetEvent<HaInputSearch>) {
    this._searchInput = ev.target.value ?? "";
    this._applySearch(this._searchInput);
  }

  private _setSearch(search: string) {
    this._search = search;
    this._storedSearch = search;
    this._writeUrl(true);
  }

  // A search still waiting on the debounce goes in first, so the URL has it
  private _flushUrl() {
    if (this._searchInput !== this._search) {
      this._applySearch.cancel();
      this._setSearch(this._searchInput);
    }

    this._queryParams.flush();
  }

  private _setSort(sort: ToolsStateSort) {
    this._sort = sort;
    this._storedSort = sort;
    this._writeUrl();
  }

  private _sortBySelected(ev: HaDropdownSelectEvent) {
    // Stays open, so pressing again flips the direction
    ev.preventDefault();

    const column = String(ev.detail.item.value);

    this._setSort({
      column,
      direction:
        this._sort.column === column && this._sort.direction === "asc"
          ? "desc"
          : "asc",
    });
  }

  private _sortingChanged(ev: HASSDomEvent<SortingChangedEvent>) {
    this._setSort({ column: ev.detail.column, direction: ev.detail.direction });
  }

  private _openSettings() {
    this._list?.openSettings();
  }

  private _columnsChanged(
    ev: HASSDomEvent<HASSDomEvents["tools-state-columns-changed"]>
  ) {
    this._columnOrder = ev.detail.columnOrder;
    this._hiddenColumns = ev.detail.hiddenColumns;
  }

  private _columnWidthsChanged(ev: HASSDomEvent<ColumnWidthsChangedEvent>) {
    this._columnWidths = ev.detail.value;
  }

  private async _openFromRow(ev: HASSDomEvent<{ entityId: string }>) {
    const entityId = ev.detail.entityId;

    if (entityId === this._openEntityId) {
      return;
    }

    // Unsaved Set state changes are asked about before another entity opens
    if (this._sidebar && !(await this._sidebar.confirmLeave())) {
      return;
    }

    this._setOpen(entityId);
  }

  private async _closeSidebar() {
    const entityId = this._openEntityId;
    this._setOpen(undefined);

    // The close button goes away with the sidebar, so focus goes back to the row
    if (entityId) {
      await this.updateComplete;
      this._list?.focusRow(entityId);
    }
  }

  private _setOpen(entityId: string | undefined) {
    this._openEntityId = entityId;
    this._storedOpen = entityId ?? "";
    this._sidebarDirty = false;

    if (!entityId) {
      this._filtersUnfolded = false;
      this._sheetHeight = undefined;
    }

    this._writeUrl();
  }

  private _sheetResized(
    ev: HASSDomEvent<HASSDomEvents["bottom-sheet-resized"]>
  ) {
    this._sheetHeight = ev.detail.height;
  }

  private _sidebarDirtyChanged(
    ev: HASSDomEvent<HASSDomEvents["tools-state-sidebar-dirty-changed"]>
  ) {
    this._sidebarDirty = ev.detail.dirty;
  }

  private _sidebarViewChanged(
    ev: HASSDomEvent<HASSDomEvents["tools-state-sidebar-view-changed"]>
  ) {
    this._sidebarView = ev.detail.view;
    this._storedSidebarView = ev.detail.view;
    this._writeUrl();
  }

  private _sidebarResized(ev: HASSDomTargetEvent<HaSplitPanel>) {
    // Popups inside the panels, like the sort menu, send the same event, and
    // without the sidebar beside the table there's no width to keep
    if (ev.target !== ev.currentTarget || ev.target.disabled) {
      return;
    }

    const width = 100 - ev.target.position;

    if (Math.round(width) === Math.round(this._sidebarWidth)) {
      return;
    }

    this._sidebarWidth = width;
    this._storedSidebarWidth = width;
    this._writeUrl(true);
  }

  private _setShowFilters(show: boolean) {
    this._showFilters = show;
    this._storedShowFilters = show;
    this._writeUrl();
  }

  // The chip also shows while the pane is folded away for the sidebar, and
  // then brings it back
  private _toggleFilters() {
    this._filtersUnfolded = true;

    if (!this._showFilters) {
      this._setShowFilters(true);
    }
  }

  private _closeFilters() {
    this._filtersUnfolded = false;
    this._setShowFilters(false);
  }

  private _filterChanged(
    ev: HASSDomTargetEvent<HTMLElement> &
      HASSDomEvent<HASSDomEvents["data-table-filter-changed"]>
  ) {
    const type = ev.target.localName;
    const filters = { ...this._filters, [type]: ev.detail.value };

    // A filter also sends back the value it was given, or an empty one for
    // none, which isn't the user's choice, so only a real change is stored
    const params = (values: DataTableFiltersValues) =>
      hasFilterSelection(values[type])
        ? JSON.stringify(
            toolsStateParamsFromView({
              search: "",
              filters: { [type]: values[type] },
            })
          )
        : "";

    if (params(filters) !== params(this._filters)) {
      this._storedFilters = { ...this._storedFilters, [type]: ev.detail.value };
      this._filters = filters;
      this._writeUrl();
    }
  }

  private _filterExpanded(
    ev: HASSDomTargetEvent<HTMLElement> & CustomEvent<{ expanded: boolean }>
  ) {
    if (ev.detail.expanded) {
      this._expandedFilter = ev.target.localName;
    } else if (this._expandedFilter === ev.target.localName) {
      this._expandedFilter = undefined;
    }
  }

  private _clearFilters() {
    this._filters = {};
    this._storedFilters = {};
    this._writeUrl();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: flex;
          flex-direction: column;
          height: 100%;
          user-select: initial;
          --ha-filter-pane-width: ${FILTER_PANE_WIDTH}px;
        }

        .main {
          display: flex;
          flex: 1;
          min-height: 0;
        }

        .content-column {
          display: flex;
          flex-direction: column;
          flex: 1;
          min-width: 0;
        }

        ha-split-panel {
          flex: 1;
          min-height: 0;
          --ha-split-panel-min: 25%;
          /* The sidebar stays wide enough for its header's buttons */
          --ha-split-panel-max: min(85%, 100% - 320px);
          --ha-split-panel-divider-hit-area: var(--ha-space-4);
        }

        ha-split-panel.closed {
          --ha-split-panel-max: 100%;
          --ha-split-panel-divider-width: 0px;
          --ha-split-panel-divider-hit-area: 0px;
        }

        /* The panels are slots that clip, which the table's virtualiser reads
           as a box of no size unless they're boxes themselves */
        ha-split-panel::part(panel) {
          display: block;
          min-width: 0;
          min-height: 0;
        }

        .table-pane,
        .sidebar-pane {
          display: flex;
          flex-direction: column;
          min-width: 0;
          min-height: 0;
          height: 100%;
        }

        .table-header {
          display: flex;
          align-items: center;
          flex: none;
          height: 56px;
          gap: var(--ha-space-4);
          padding-inline: calc(
              var(--ha-space-4) + var(--safe-area-inset-left, 0px)
            )
            var(--ha-space-4);
          box-sizing: border-box;
          border-bottom: 1px solid var(--divider-color);
          overflow-x: auto;
          scrollbar-width: none;
          background: var(
            --ha-panel-toolbar-background,
            var(--ha-panel-background, var(--primary-background-color))
          );
        }

        .table-header ha-input-search {
          flex: 1;
          min-width: 160px;
          --ha-input-search-height: 32px;
          --ha-input-search-border-radius: 10px;
        }

        .search-toolbar {
          display: flex;
          align-items: center;
          flex: none;
          padding: 0 var(--ha-space-4);
        }

        .search-toolbar ha-input-search {
          flex: 1;
          min-width: 0;
        }

        .narrow-toolbar {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          width: 100%;
          padding-inline: var(--ha-space-4);
          box-sizing: border-box;
          overflow-x: auto;
          scrollbar-width: none;
        }

        .spacer {
          flex: 1;
        }

        ha-assist-chip {
          --ha-assist-chip-container-shape: 10px;
          --ha-assist-chip-container-color: var(--card-background-color);
        }

        ha-dropdown ha-assist-chip {
          --ha-assist-chip-trailing-space: 8px;
        }

        .icon-chip {
          --ha-assist-chip-icon-label-space: 0;
          --ha-assist-chip-trailing-space: 8px;
        }

        tools-state-list {
          flex: 1;
          min-height: 0;
        }

        /* The phone sheet covers the end of the table, so the last rows can
           scroll above it. At full height its backdrop covers the table */
        tools-state-list.under-sheet {
          --data-table-empty-row-height: min(
            var(--tools-state-sheet-height, 50vh),
            50vh
          );
        }

        ha-snap-bottom-sheet {
          --ha-bottom-sheet-surface-background: var(--card-background-color);
          /* The sidebar's header actions sit under the handle, so it can't
             reach over them */
          --ha-bottom-sheet-handle-padding: var(--ha-space-2);
        }

        ha-snap-bottom-sheet tools-state-sidebar {
          box-sizing: border-box;
          padding-top: var(--ha-space-5);
          /* The sheet reaches the bottom of the screen */
          padding-bottom: var(--safe-area-inset-bottom, 0px);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state": HaPanelDevState;
  }
}
