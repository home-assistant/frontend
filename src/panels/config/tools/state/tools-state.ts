import type { ContextType } from "@lit/context";
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiEyeOutline,
  mdiMenuDown,
  mdiPencil,
  mdiTableCog,
  mdiTarget,
  mdiTuneVariant,
  mdiViewColumnOutline,
} from "@mdi/js";
import type {
  HassEntityStates,
  HassServiceTarget,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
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
import {
  toolsStateParamsFromView,
  toolsStateQueryParamConfig,
  toolsStateViewFromUrl,
  type ToolsStateFilterMode,
  type ToolsStateView,
} from "../../../../common/url/tools-state-query-params";
import "../../../../components/chips/ha-assist-chip";
import type { SortingChangedEvent } from "../../../../components/data-table/ha-data-table";
import { filterData } from "../../../../components/data-table/sort-filter";
import type { EntityDetailsDisplay } from "../../../../components/entity/ha-entity-details";
import "../../../../components/ha-button-toggle-group";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-filter-entity-types";
import "../../../../components/ha-filter-integrations";
import "../../../../components/ha-filter-pane";
import "../../../../components/ha-filter-pane-chip";
import "../../../../components/ha-sources-picker";
import {
  applySourceFilters,
  countSourceFilters,
  countTargets,
  setSourceFilter,
  sourceFiltersStyles,
  type SourceFilters,
} from "../../../../components/ha-sources-picker";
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
  fetchEntitySourcesWithCache,
  type EntitySources,
} from "../../../../data/entity/entity_sources";
import { formatRawAttributeValue } from "../../../../data/entity/entity_details";
import { resolveEntityIDs } from "../../../../data/selector";
import { haStyle } from "../../../../resources/styles";
import { showToolsStateEntityDialog } from "./show-dialog-tools-state-entity";
import "./tools-state-column-filters";
import type { StateColumnFilterOptions } from "./tools-state-column-filters";
import {
  countColumnFilters,
  entityArea,
  entityDevice,
  filterStatesByColumns,
  type StateColumnFilters,
} from "./tools-state-filter";
import {
  STATE_LIST_NARROW_COLUMNS,
  STATE_LIST_SORT_COLUMNS,
  type StateListSort,
  type StateRow,
  type ToolsStateList,
} from "./tools-state-list";

const DISPLAYS: EntityDetailsDisplay[] = ["both", "translated", "raw"];

// The quick find searches these row fields, as a data table search does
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

  // View settings, kept across sessions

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

  @storage({ key: "devToolsStatesFilterMode", state: false, subscribe: false })
  private _storedMode: ToolsStateFilterMode = "targets";

  @storage({ key: "devToolsStatesTargets", state: false, subscribe: false })
  private _storedTargets: HassServiceTarget = {};

  @storage({
    key: "devToolsStatesSourceFilters",
    state: false,
    subscribe: false,
  })
  private _storedSourceFilters: SourceFilters = {};

  @storage({
    key: "devToolsStatesColumnFilters",
    state: false,
    subscribe: false,
  })
  private _storedColumnFilters: StateColumnFilters = {};

  @storage({
    key: "devToolsStatesSearch",
    storage: "sessionStorage",
    state: false,
    subscribe: false,
  })
  private _storedSearch = "";

  // What the page shows

  @state() private _mode: ToolsStateFilterMode = "targets";

  @state() private _search = "";

  @state() private _targets: HassServiceTarget = {};

  @state() private _sourceFilters: SourceFilters = {};

  @state() private _columnFilters: StateColumnFilters = {};

  @state() private _searchMatches?: ReadonlySet<string>;

  @state() private _showSources?: boolean;

  @state() private _showColumnFilters = false;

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
    // The source filters label themselves with keys from the config panel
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

  // ── View state ────────────────────────────────────────────────────────

  private _urlView(): ToolsStateView | undefined {
    const searchParams = this._queryParams.searchParams();

    return searchParams ? toolsStateViewFromUrl(searchParams) : undefined;
  }

  /** Show a linked view, or what the user picked last when there is none. */
  private _applyView(view: ToolsStateView | undefined) {
    const shown = view ?? {
      search: this._storedSearch,
      mode: this._storedMode,
      targets: this._storedTargets,
      sourceFilters: this._storedSourceFilters,
      columnFilters: this._storedColumnFilters,
    };

    this._search = shown.search;
    this._mode = shown.mode;
    this._targets = shown.targets;
    this._sourceFilters = shown.sourceFilters;
    this._columnFilters = shown.columnFilters;

    if (shown.open) {
      this._openLinkedDetails(shown.open);
    }
  }

  /**
   * Open the details a link asks for. The URL drops `open` first, so closing
   * the dialog, which goes back in history, doesn't land on it and open it
   * again.
   */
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
        mode: this._mode,
        targets: this._targets,
        sourceFilters: this._sourceFilters,
        columnFilters: this._columnFilters,
      }),
      debounced
    );
  }

  // ── Rows ──────────────────────────────────────────────────────────────

  private _rows(): StateRow[] {
    const deviceShown = this._deviceColumnShown();

    return this._buildRows(
      this._visibleIds(
        this._mode,
        this._states,
        this._registries,
        this._targets,
        this._sourceFilters,
        this._columnFilters,
        this._entitySources,
        deviceShown
      ),
      this._states,
      this._registries,
      this._formatters,
      deviceShown
    );
  }

  /**
   * Whether the Device column shows, as the data table decides it, so names
   * leave out the device only when it's beside them.
   */
  private _deviceColumnShown(): boolean {
    if (this.narrow) {
      return false;
    }

    return this._columnOrder?.includes("device")
      ? !this._hiddenColumns?.includes("device")
      : true;
  }

  private _visibleIds = memoizeOne(
    (
      mode: ToolsStateFilterMode,
      states: HassEntityStates,
      registries: ContextType<typeof registriesContext>,
      targets: HassServiceTarget,
      sourceFilters: SourceFilters,
      columnFilters: StateColumnFilters,
      entitySources: EntitySources | undefined,
      deviceColumnShown: boolean
    ): string[] => {
      if (mode === "columns") {
        return filterStatesByColumns(
          states,
          columnFilters,
          this._formatters.formatEntityName,
          registries,
          deviceColumnShown
        ).map((stateObj) => stateObj.entity_id);
      }

      const targetIds = countTargets(targets)
        ? resolveEntityIDs(
            {
              states,
              entities: registries.entities,
              devices: registries.devices,
            },
            targets,
            registries.entities,
            registries.devices,
            registries.areas
          ).filter((entityId) => entityId in states)
        : Object.keys(states);

      return applySourceFilters(
        targetIds,
        sourceFilters,
        states,
        registries.entities,
        entitySources
      ).sort();
    }
  );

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

  // ── Quick find ────────────────────────────────────────────────────────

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

  /** Search the rows in the data table's worker, dropping stale results. */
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

  private _columnFilterOptions = memoizeOne(
    (rows: StateRow[]): StateColumnFilterOptions => {
      const distinct = (values: (string | undefined)[]) =>
        [...new Set(values.filter((value): value is string => !!value))].sort(
          (a, b) => a.localeCompare(b)
        );

      return {
        state: distinct(rows.map((row) => row.stateObj.state)),
        device: distinct(rows.map((row) => row.device)),
        area: distinct(rows.map((row) => row.area)),
      };
    }
  );

  // ── Render ────────────────────────────────────────────────────────────

  protected render() {
    const localize = this._i18n.localize;
    const rows = this._rows();
    const shownRows = this._shownRows(rows, this._searchMatches);
    const total = Object.keys(this._states).length;
    const sourcesShown = this._mode === "targets" && this._sourcesShown();

    const targetCount =
      countTargets(this._targets) + countSourceFilters(this._sourceFilters);

    const columnFilterCount = countColumnFilters(this._columnFilters);

    const resultCount = localize(
      "ui.panel.config.tools.tabs.states.result_count",
      { count: shownRows.length, total }
    );

    const filterChip =
      this._mode === "targets"
        ? !sourcesShown || this.narrow
          ? html`<ha-filter-pane-chip
              .label=${this._sourcesLabel(shownRows.length, targetCount)}
              .path=${mdiTuneVariant}
              .count=${targetCount}
              .active=${targetCount > 0}
              @click=${this._toggleSources}
            ></ha-filter-pane-chip>`
          : nothing
        : this.narrow
          ? html`<ha-filter-pane-chip
              .label=${localize("ui.panel.config.tools.tabs.states.filters")}
              .path=${mdiViewColumnOutline}
              .count=${columnFilterCount}
              .active=${columnFilterCount > 0}
              @click=${this._openColumnFilters}
            ></ha-filter-pane-chip>`
          : nothing;

    const modeToggle = html`<ha-button-toggle-group
      .buttons=${[
        {
          label: localize("ui.panel.config.tools.tabs.states.mode_targets"),
          iconPath: mdiTarget,
          value: "targets",
        },
        {
          label: localize("ui.panel.config.tools.tabs.states.mode_columns"),
          iconPath: mdiViewColumnOutline,
          value: "columns",
        },
      ]}
      ?show-labels=${!this.narrow}
      no-wrap
      size="s"
      .active=${this._mode}
      @value-changed=${this._modeChanged}
    ></ha-button-toggle-group>`;

    const searchBar = html`<ha-input-search
      appearance="outlined"
      .placeholder=${localize("ui.panel.config.tools.tabs.states.search")}
      .value=${this._search}
      @input=${this._searchChanged}
      @blur=${this._flushUrl}
    ></ha-input-search>`;

    // Phones show the icon alone, to fit the row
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

    return html`
      <div class="main">
        ${sourcesShown ? this._renderSourcesPane(targetCount, shownRows.length) : nothing}
        ${
          this._mode === "columns" && this.narrow && this._showColumnFilters
            ? html`<ha-filter-pane
                .narrow=${this.narrow}
                .label=${localize("ui.panel.config.tools.tabs.states.filters")}
                .path=${mdiViewColumnOutline}
                .count=${columnFilterCount}
                .resultCount=${shownRows.length}
                @close-filter-pane=${this._closeColumnFilters}
                @clear-filter=${this._clearColumnFilters}
              >
                <tools-state-column-filters
                  class="pane-filters"
                  layout="vertical"
                  .filters=${this._columnFilters}
                  .options=${this._columnFilterOptions(rows)}
                  @tools-state-column-filters-changed=${this._columnFiltersChanged}
                ></tools-state-column-filters>
              </ha-filter-pane>`
            : nothing
        }
        <div class="content-column">
          ${
            this.narrow
              ? html`<div class="search-toolbar">${searchBar}</div>`
              : html`<div class="table-header">
                  ${filterChip}${modeToggle}${searchBar}${this._renderSortMenu()}${this._renderViewMenu()}${settingsChip}${setStateChip}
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
            .columnFilters=${this._mode === "columns" ? this._columnFilters : undefined}
            .columnFilterOptions=${this._columnFilterOptions(rows)}
            @tools-state-open=${this._openDetailsFromRow}
            @tools-state-set-state=${this._openSetStateFromRow}
            @tools-state-column-filters-changed=${this._columnFiltersChanged}
            @tools-state-columns-changed=${this._columnsChanged}
            @sorting-changed=${this._sortingChanged}
          >
            ${
              this.narrow
                ? html`<div slot="narrow-toolbar" class="narrow-toolbar">
                    ${filterChip}${modeToggle}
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

  private _sourcesLabel(count: number, targetCount: number) {
    return targetCount
      ? this._i18n.localize("ui.panel.config.tools.tabs.states.sources_count", {
          count,
        })
      : this._i18n.localize("ui.panel.config.tools.tabs.states.sources");
  }

  private _renderSourcesPane(targetCount: number, count: number) {
    return html`<ha-filter-pane
      .narrow=${this.narrow}
      .label=${this._sourcesLabel(count, targetCount)}
      .path=${mdiTuneVariant}
      .count=${targetCount}
      .resultCount=${targetCount ? count : undefined}
      @close-filter-pane=${this._closeSources}
      @clear-filter=${this._clearSources}
    >
      <ha-sources-picker
        .value=${this._targets}
        .filters=${this._sourceFilters}
        .entitySources=${this._entitySources}
        .description=${this._i18n.localize(
          "ui.panel.config.tools.tabs.states.no_targets"
        )}
        @value-changed=${this._targetsChanged}
      ></ha-sources-picker>
      <div
        class=${classMap({ filters: true, expanded: !!this._expandedFilter })}
      >
        <ha-filter-entity-types
          .value=${this._sourceFilters.types}
          .expanded=${this._expandedFilter === "ha-filter-entity-types"}
          @data-table-filter-changed=${this._typesChanged}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-entity-types>
        <ha-filter-integrations
          .value=${this._sourceFilters.integrations}
          .expanded=${this._expandedFilter === "ha-filter-integrations"}
          @data-table-filter-changed=${this._integrationsChanged}
          @expanded-changed=${this._filterExpanded}
        ></ha-filter-integrations>
      </div>
    </ha-filter-pane>`;
  }

  private _renderViewMenu() {
    const localize = this._i18n.localize;

    return html`<ha-dropdown @wa-select=${this._viewMenuSelected}>
      <ha-assist-chip
        slot="trigger"
        .label=${localize("ui.panel.config.tools.tabs.states.view")}
      >
        <ha-svg-icon slot="icon" .path=${mdiEyeOutline}></ha-svg-icon>
        <ha-svg-icon slot="trailing-icon" .path=${mdiMenuDown}></ha-svg-icon>
      </ha-assist-chip>
      ${DISPLAYS.map(
        (display) =>
          html`<ha-dropdown-item
            type="checkbox"
            .value=${display}
            .checked=${this._display === display}
          >
            ${localize(`ui.panel.config.tools.tabs.states.show_${display}`)}
          </ha-dropdown-item>`
      )}
    </ha-dropdown>`;
  }

  // The data table's Sort by menu, as data table pages show it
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

  // ── Handlers ──────────────────────────────────────────────────────────

  private _searchChanged(ev: HASSDomTargetEvent<HaInputSearch>) {
    this._search = ev.target.value ?? "";
    this._storedSearch = this._search;
    this._writeUrl(true);
  }

  private _flushUrl() {
    this._queryParams.flush();
  }

  private _modeChanged(ev: CustomEvent<{ value?: string }>) {
    const mode: ToolsStateFilterMode =
      ev.detail.value === "columns" ? "columns" : "targets";

    if (mode === this._mode) {
      return;
    }

    this._mode = mode;
    this._storedMode = mode;
    this._writeUrl();
  }

  private _viewMenuSelected(ev: HaDropdownSelectEvent) {
    const display = DISPLAYS.find((item) => item === ev.detail.item.value);

    if (display) {
      this._display = display;
    }
  }

  private _sortBySelected(ev: HaDropdownSelectEvent) {
    // Keep the menu open, so pressing again flips the direction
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

  // Targets mode, as History and Activity do it

  private _sourcesShown(): boolean {
    return this._showSources ?? !this.narrow;
  }

  private _toggleSources() {
    this._showSources = !this._sourcesShown();
  }

  private _closeSources() {
    this._showSources = false;
  }

  private _targetsChanged(ev: CustomEvent<{ value?: HassServiceTarget }>) {
    this._targets = ev.detail.value || {};
    this._storedTargets = this._targets;
    this._writeUrl();
  }

  private _typesChanged(
    ev: HASSDomEvent<HASSDomEvents["data-table-filter-changed"]>
  ) {
    this._setSourceFilter("types", ev);
  }

  private _integrationsChanged(
    ev: HASSDomEvent<HASSDomEvents["data-table-filter-changed"]>
  ) {
    this._setSourceFilter("integrations", ev);
  }

  private _setSourceFilter(
    key: keyof SourceFilters,
    ev: HASSDomEvent<HASSDomEvents["data-table-filter-changed"]>
  ) {
    this._sourceFilters = setSourceFilter(
      this._sourceFilters,
      key,
      ev.detail.value
    );
    this._storedSourceFilters = this._sourceFilters;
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

  private _clearSources() {
    this._targets = {};
    this._sourceFilters = {};
    this._storedTargets = this._targets;
    this._storedSourceFilters = this._sourceFilters;
    this._writeUrl();
  }

  // Columns mode

  private _columnFiltersChanged(
    ev: HASSDomEvent<{ filters: StateColumnFilters }>
  ) {
    this._columnFilters = ev.detail.filters;
    this._storedColumnFilters = this._columnFilters;
    this._writeUrl(true);
  }

  private _openColumnFilters() {
    this._showColumnFilters = true;
  }

  private _closeColumnFilters() {
    this._showColumnFilters = false;
  }

  private _clearColumnFilters() {
    this._columnFilters = {};
    this._storedColumnFilters = this._columnFilters;
    this._writeUrl();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      sourceFiltersStyles,
      css`
        :host {
          display: flex;
          flex-direction: column;
          height: 100%;
          user-select: initial;
          --ha-filter-pane-width: 340px;
          --ha-generic-picker-width: min(400px, calc(100vw - 32px));
          --ha-generic-picker-max-width: 400px;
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

        /* The header of data table pages, as Statistics has it */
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

        ha-button-toggle-group {
          flex: none;
        }

        tools-state-list {
          flex: 1;
          min-height: 0;
        }

        .pane-filters {
          padding: var(--ha-space-3) var(--ha-space-4);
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
