import type { ContextType } from "@lit/context";
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiEyeOutline,
  mdiFilterVariant,
  mdiMenuDown,
  mdiPencil,
  mdiTableCog,
} from "@mdi/js";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { QueryParamsController } from "../../../../common/controllers/query-params-controller";
import { consume } from "../../../../common/decorators/consume";
import { storage } from "../../../../common/decorators/storage";
import type {
  HASSDomEvent,
  HASSDomTargetEvent,
} from "../../../../common/dom/fire_event";
import { computeAreaName } from "../../../../common/entity/compute_area_name";
import { computeDeviceName } from "../../../../common/entity/compute_device_name";
import { createQueryString } from "../../../../common/url/query-params";
import {
  toolsStateParamsFromView,
  toolsStateQueryParamConfig,
  toolsStateViewFromUrl,
  type ToolsStateView,
} from "../../../../common/url/tools-state-query-params";
import "../../../../components/chips/ha-assist-chip";
import type { SortingChangedEvent } from "../../../../components/data-table/ha-data-table";
import { filterData } from "../../../../components/data-table/sort-filter";
import type { EntityDetailsDisplay } from "../../../../components/entity/ha-entity-details";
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
import "../../../../components/ha-svg-icon";
import "../../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../../components/input/ha-input-search";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
  statesContext,
} from "../../../../data/context";
import {
  countActiveFilters,
  type DataTableFiltersItems,
  type DataTableFiltersValues,
} from "../../../../data/data_table_filters";
import {
  fetchEntitySourcesWithCache,
  type EntitySources,
} from "../../../../data/entity/entity_sources";
import { formatRawAttributeValue } from "../../../../data/entity/entity_details";
import { haStyle } from "../../../../resources/styles";
import { showToolsStateEntityDialog } from "./show-dialog-tools-state-entity";
import "./tools-state-filter-attribute";
import {
  ATTRIBUTE_FILTER,
  entityArea,
  entityDevice,
  filterStates,
} from "./tools-state-filter";
import {
  STATE_LIST_NARROW_COLUMNS,
  STATE_LIST_SORT_COLUMNS,
  type StateListSort,
  type StateRow,
  type ToolsStateList,
} from "./tools-state-list";

const DISPLAYS: EntityDetailsDisplay[] = ["both", "translated", "raw"];

const TIMESTAMP_STATE = /^\d{4}-\d{2}-\d{2}/;

const QUICK_FIND_COLUMNS = Object.fromEntries(
  [
    "id",
    "name",
    "state",
    "stateTranslated",
    "device",
    "area",
    "attributes",
  ].map((key) => [key, { filterable: true }])
);

interface QuickFindRow {
  id: string;
  name: string;
  state: string;
  stateTranslated: string;
  device: string;
  area: string;
  attributes: string;
}

const filtersQueryString = (filters: DataTableFiltersValues) =>
  createQueryString(
    toolsStateParamsFromView({ search: "", filters }),
    toolsStateQueryParamConfig
  );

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

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @storage({ key: "devToolsStatesHiddenColumns", state: true })
  private _hiddenColumns?: string[];

  @storage({ key: "devToolsStatesColumnOrder", state: true })
  private _columnOrder?: string[];

  @storage({ key: "devToolsStatesSort", state: true })
  private _sort: StateListSort = { direction: null };

  @storage({ key: "devToolsStatesDisplay", state: true })
  private _display: EntityDetailsDisplay = "both";

  // What the user last picked; a link shows its own values without storing
  // them

  @storage({ key: "devToolsStatesFilters", state: false, subscribe: false })
  private _storedFilters: DataTableFiltersValues = {};

  @storage({
    key: "devToolsStatesSearch",
    storage: "sessionStorage",
    state: false,
    subscribe: false,
  })
  private _storedSearch = "";

  @state() private _search = "";

  @state() private _filters: DataTableFiltersValues = {};

  @state() private _filteredItems: DataTableFiltersItems = {};

  @state() private _searchMatches?: ReadonlySet<string>;

  @state() private _showFilters?: boolean;

  @state() private _expandedFilter?: string;

  @state() private _entitySources?: EntitySources;

  @query("tools-state-list") private _list?: ToolsStateList;

  private _searchRun = 0;

  private _queryParams = new QueryParamsController(
    this,
    toolsStateQueryParamConfig,
    {
      enabled: () => true,
      navigated: () => this._applyView(this._urlView()),
    }
  );

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);

    if (!this.hasUpdated) {
      this._applyView(this._urlView());
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>): void {
    super.firstUpdated(changedProps);
    // The filters label themselves with keys from the config panel
    this._i18n.loadFragmentTranslation("config");
    fetchEntitySourcesWithCache(this._api.callWS, this._states).then(
      (sources) => {
        this._entitySources = sources;
      }
    );
  }

  protected updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);

    if (!this._search.trim()) {
      this._searchRun++;
      this._lastSearchedRows = undefined;
      this._lastSearch = undefined;

      if (this._searchMatches) {
        this._searchMatches = undefined;
      }

      return;
    }

    const rows = this._rows();

    if (this._search !== this._lastSearch || rows !== this._lastSearchedRows) {
      this._lastSearch = this._search;
      this._lastSearchedRows = rows;
      this._runQuickFind(rows, this._search);
    }
  }

  private _urlView(): ToolsStateView | undefined {
    const searchParams = this._queryParams.searchParams();

    return searchParams ? toolsStateViewFromUrl(searchParams) : undefined;
  }

  private _applyView(view: ToolsStateView | undefined) {
    const shown = view ?? {
      search: this._storedSearch,
      filters: this._storedFilters,
    };

    this._search = shown.search;
    this._filters = shown.filters;

    if (shown.open) {
      this._openLinkedDetails(shown.open);
    }
  }

  // Closing the dialog goes back in history, so `open` leaves the URL first
  // to keep it from opening again
  private async _openLinkedDetails(entityId: string) {
    await this.updateComplete;
    this._writeUrl();
    this._queryParams.flush();
    showToolsStateEntityDialog(this, { entityId });
  }

  private _writeUrl(debounced = false) {
    this._queryParams.write(
      toolsStateParamsFromView({
        search: this._search,
        filters: this._filters,
      }),
      debounced
    );
  }

  private _rows(): StateRow[] {
    const deviceShown = this._deviceColumnShown();

    return this._buildRows(
      this._visibleIds(
        this._states,
        this._filters,
        this._filteredItems,
        this._registries.entities,
        this._entitySources
      ),
      this._states,
      this._registries,
      this._formatters,
      deviceShown
    );
  }

  // Names leave out the device only when the Device column is beside them
  private _deviceColumnShown(): boolean {
    if (this.narrow) {
      return false;
    }

    return this._columnOrder?.includes("device")
      ? !this._hiddenColumns?.includes("device")
      : true;
  }

  private _visibleIds = memoizeOne(filterStates);

  private _buildRows = memoizeOne(
    (
      ids: string[],
      states: HassEntityStates,
      registries: ContextType<typeof registriesContext>,
      formatters: ContextType<typeof formattersContext>,
      deviceColumnShown: boolean
    ): StateRow[] =>
      ids.map((entityId) => {
        const stateObj = states[entityId];
        const device = entityDevice(entityId, registries);
        const area = entityArea(entityId, registries);

        return {
          id: entityId,
          stateObj,
          name: formatters.formatEntityName(
            stateObj,
            deviceColumnShown ? { type: "entity" } : undefined
          ),
          state: stateObj.state,
          stateTranslated: formatters.formatEntityState(stateObj),
          device: device ? computeDeviceName(device) : undefined,
          area: area ? computeAreaName(area) : undefined,
          lastChanged: stateObj.last_changed,
        };
      })
  );

  private _shownRows = memoizeOne(
    (rows: StateRow[], matches: ReadonlySet<string> | undefined) =>
      matches ? rows.filter((row) => matches.has(row.id)) : rows
  );

  // Readings like numbers and timestamps would bury the shared states, and
  // the search finds them
  private _stateOptions = memoizeOne(
    (states: HassEntityStates): FilterStateOption[] => {
      const counts = new Map<string, number>();

      for (const { state: value } of Object.values(states)) {
        if (
          value === "" ||
          !Number.isNaN(Number(value)) ||
          TIMESTAMP_STATE.test(value)
        ) {
          continue;
        }

        counts.set(value, (counts.get(value) ?? 0) + 1);
      }

      return [...counts]
        .sort(
          ([a, countA], [b, countB]) => countB - countA || a.localeCompare(b)
        )
        .map(([value]) => ({ value, label: value }));
    }
  );

  private _lastSearchedRows?: StateRow[];

  private _lastSearch?: string;

  private _quickFindRows = memoizeOne((rows: StateRow[]): QuickFindRow[] =>
    rows.map((row) => {
      const { stateObj } = row;

      return {
        id: row.id,
        name: row.name,
        state: row.state,
        stateTranslated: row.stateTranslated,
        device: row.device ?? "",
        area: row.area ?? "",
        attributes: Object.entries(stateObj.attributes)
          .map(
            ([key, value]) =>
              `${key} ${this._formatters.formatEntityAttributeName(
                stateObj,
                key
              )} ${formatRawAttributeValue(value)} ${this._formatters.formatEntityAttributeValue(
                stateObj,
                key
              )}`
          )
          .join(" "),
      };
    })
  );

  private async _runQuickFind(rows: StateRow[], search: string) {
    const run = ++this._searchRun;

    const matches = await filterData(
      this._quickFindRows(rows),
      QUICK_FIND_COLUMNS,
      search
    );

    if (run === this._searchRun) {
      this._searchMatches = new Set(matches.map((match) => match.id));
    }
  }

  protected render() {
    const localize = this._i18n.localize;
    const rows = this._rows();
    const shownRows = this._shownRows(rows, this._searchMatches);
    const total = Object.keys(this._states).length;
    const paneShown = this._showFilters ?? !this.narrow;
    const filterCount = countActiveFilters(Object.values(this._filters));

    const resultCount = localize(
      "ui.panel.config.tools.tabs.states.result_count",
      { count: shownRows.length, total }
    );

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
      .value=${this._search}
      @input=${this._searchChanged}
      @blur=${this._flushUrl}
    ></ha-input-search>`;

    const setStateChip = html`<ha-assist-chip
      class=${this.narrow ? "icon-chip" : ""}
      .label=${
        this.narrow
          ? ""
          : localize("ui.panel.config.tools.tabs.states.set_state")
      }
      .title=${localize("ui.panel.config.tools.tabs.states.set_state")}
      @click=${this._openSetStateFromToolbar}
    >
      <ha-svg-icon slot="icon" .path=${mdiPencil}></ha-svg-icon>
    </ha-assist-chip>`;

    const settingsChip = html`<ha-assist-chip
      class="icon-chip"
      .title=${localize("ui.components.subpage-data-table.settings")}
      @click=${this._openSettings}
    >
      <ha-svg-icon slot="icon" .path=${mdiTableCog}></ha-svg-icon>
    </ha-assist-chip>`;

    const filters = this._renderFilters();

    return html`
      <div class="main">
        ${
          paneShown
            ? html`<ha-filter-pane
                .narrow=${this.narrow}
                .count=${filterCount}
                .resultCount=${shownRows.length}
                @close-filter-pane=${this._closeFilters}
                @clear-filter=${this._clearFilters}
              >
                ${filters}
              </ha-filter-pane>`
            : html`<div hidden>${filters}</div>`
        }
        <div class="content-column">
          ${
            this.narrow
              ? html`<div class="search-toolbar">${searchBar}</div>`
              : html`<div class="table-header">
                  ${filterChip}${searchBar}${this._renderSortMenu()}${this._renderViewMenu()}${settingsChip}${setStateChip}
                </div>`
          }
          <tools-state-list
            .rows=${shownRows}
            .display=${this._display}
            .narrow=${this.narrow}
            .hiddenColumns=${this._hiddenColumns}
            .columnOrder=${this._columnOrder}
            .sortColumn=${this._sort.column}
            .sortDirection=${this._sort.direction}
            @tools-state-open=${this._openDetailsFromRow}
            @tools-state-set-state=${this._openSetStateFromRow}
            @tools-state-columns-changed=${this._columnsChanged}
            @sorting-changed=${this._sortingChanged}
          >
            ${
              this.narrow
                ? html`<div slot="narrow-toolbar" class="narrow-toolbar">
                    ${filterChip}
                    <span class="spacer"></span>
                    ${this._renderSortMenu()}${this._renderViewMenu()}${settingsChip}${setStateChip}
                  </div>`
                : nothing
            }
          </tools-state-list>
          <div class="visually-hidden" role="status">${resultCount}</div>
        </div>
      </div>
    `;
  }

  // Kept in the DOM while the pane is closed, so the floor, area and device
  // filters still look up their entities
  private _renderFilters() {
    const localize = this._i18n.localize;

    return html`
      <ha-filter-floor-areas
        type="entity"
        .value=${this._filters["ha-filter-floor-areas"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-floor-areas"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-floor-areas>
      <ha-filter-devices
        type="entity"
        .value=${this._filters["ha-filter-devices"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-devices"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-devices>
      <ha-filter-entities
        .value=${this._filters["ha-filter-entities"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-entities"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-entities>
      <ha-filter-device-classes
        .label=${localize("ui.panel.config.entities.picker.headers.device_class")}
        .value=${this._filters["ha-filter-device-classes"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-device-classes"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-device-classes>
      <ha-filter-domains
        .value=${this._filters["ha-filter-domains"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-domains"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-domains>
      <ha-filter-integrations
        .value=${this._filters["ha-filter-integrations"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-integrations"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-integrations>
      <ha-filter-labels
        .value=${this._filters["ha-filter-labels"]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-labels"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-labels>
      <ha-filter-states
        .label=${localize("ui.panel.config.tools.tabs.states.state")}
        .value=${this._filters["ha-filter-states"]}
        .states=${this._stateOptions(this._states)}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === "ha-filter-states"}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></ha-filter-states>
      <tools-state-filter-attribute
        .value=${this._filters[ATTRIBUTE_FILTER]}
        .narrow=${this.narrow}
        .expanded=${this._expandedFilter === ATTRIBUTE_FILTER}
        @data-table-filter-changed=${this._filterChanged}
        @expanded-changed=${this._filterExpanded}
      ></tools-state-filter-attribute>
    `;
  }

  private _renderViewMenu() {
    const localize = this._i18n.localize;

    return html`<ha-dropdown @wa-select=${this._viewMenuSelected}>
      <ha-assist-chip
        slot="trigger"
        .label=${localize(`ui.panel.config.tools.tabs.states.show_${this._display}`)}
        .title=${localize("ui.panel.config.tools.tabs.states.view")}
      >
        <ha-svg-icon slot="icon" .path=${mdiEyeOutline}></ha-svg-icon>
        <ha-svg-icon slot="trailing-icon" .path=${mdiMenuDown}></ha-svg-icon>
      </ha-assist-chip>
      ${DISPLAYS.map(
        (display) =>
          html`<ha-dropdown-item
            .value=${display}
            .selected=${this._display === display}
          >
            ${localize(`ui.panel.config.tools.tabs.states.show_${display}`)}
          </ha-dropdown-item>`
      )}
    </ha-dropdown>`;
  }

  private _renderSortMenu() {
    const localize = this._i18n.localize;
    const sortColumn = this._sort.column;

    const columns = STATE_LIST_SORT_COLUMNS.filter(
      (column) => !this.narrow || STATE_LIST_NARROW_COLUMNS.includes(column.id)
    );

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
      ${columns.map(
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
    this._search = ev.target.value ?? "";
    this._storedSearch = this._search;
    this._writeUrl(true);
  }

  private _flushUrl() {
    this._queryParams.flush();
  }

  private _viewMenuSelected(ev: HaDropdownSelectEvent) {
    const display = DISPLAYS.find((item) => item === ev.detail.item.value);

    if (display) {
      this._display = display;
    }
  }

  private _sortBySelected(ev: HaDropdownSelectEvent) {
    // Stays open, so pressing again flips the direction
    ev.preventDefault();

    const column = String(ev.detail.item.value);

    this._sort = {
      column,
      direction:
        this._sort.column === column && this._sort.direction === "asc"
          ? "desc"
          : "asc",
    };
  }

  private _sortingChanged(ev: HASSDomEvent<SortingChangedEvent>) {
    this._sort = { column: ev.detail.column, direction: ev.detail.direction };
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

  private _openDetailsFromRow(ev: HASSDomEvent<{ entityId: string }>) {
    showToolsStateEntityDialog(this, { entityId: ev.detail.entityId });
  }

  private _openSetStateFromRow(ev: HASSDomEvent<{ entityId: string }>) {
    showToolsStateEntityDialog(this, {
      entityId: ev.detail.entityId,
      view: "set-state",
    });
  }

  private _openSetStateFromToolbar() {
    showToolsStateEntityDialog(this, { view: "set-state" });
  }

  private _toggleFilters() {
    this._showFilters = !(this._showFilters ?? !this.narrow);
  }

  private _closeFilters() {
    this._showFilters = false;
  }

  private _filterChanged(
    ev: HASSDomTargetEvent<HTMLElement> &
      HASSDomEvent<HASSDomEvents["data-table-filter-changed"]>
  ) {
    const type = ev.target.localName;
    const filters = { ...this._filters, [type]: ev.detail.value };

    // A filter also sends back the value it was given once it has found its
    // items, which isn't the user's choice
    if (filtersQueryString(filters) !== filtersQueryString(this._filters)) {
      this._storedFilters = filters;
    }

    this._filters = filters;
    this._filteredItems = { ...this._filteredItems, [type]: ev.detail.items };
    this._writeUrl();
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
    this._filteredItems = {};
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
          --ha-filter-pane-width: 340px;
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

        .table-header {
          display: flex;
          align-items: center;
          flex: none;
          height: 56px;
          gap: var(--ha-space-4);
          padding-inline: calc(
              var(--ha-space-4) + var(--safe-area-inset-left, 0px)
            )
            calc(var(--ha-space-4) + var(--safe-area-inset-right, 0px));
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

        .visually-hidden {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip: rect(0 0 0 0);
          white-space: nowrap;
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
