import "@home-assistant/webawesome/dist/components/divider/divider";
import type { ContextType } from "@lit/context";
import {
  mdiArrowCollapseVertical,
  mdiArrowExpandVertical,
  mdiEyeOutline,
  mdiPencil,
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
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import { QueryParamsController } from "../../../../common/controllers/query-params-controller";
import { consume } from "../../../../common/decorators/consume";
import { storage } from "../../../../common/decorators/storage";
import type {
  HASSDomCurrentTargetEvent,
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
import { filterData } from "../../../../components/data-table/sort-filter";
import type { EntityDetailsDisplay } from "../../../../components/entity/ha-entity-details";
import "../../../../components/ha-button";
import "../../../../components/ha-button-toggle-group";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-filter-entity-types";
import "../../../../components/ha-filter-integrations";
import "../../../../components/ha-filter-pane";
import "../../../../components/ha-filter-pane-chip";
import "../../../../components/ha-icon-button";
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
import type { HomeAssistant } from "../../../../types";
import { showToolsSetStateDialog } from "./show-dialog-tools-set-state";
import "./tools-state-column-filters";
import type { StateColumnFilterOptions } from "./tools-state-column-filters";
import {
  countColumnFilters,
  entityArea,
  entityDevice,
  filterStatesByColumns,
  type StateColumnFilters,
} from "./tools-state-filter";
import "./tools-state-list";
import type { StateListColumns, StateRow } from "./tools-state-list";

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
  @property({ attribute: false }) public hass!: HomeAssistant;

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

  @storage({ key: "devToolsShowDevice", state: true })
  private _showDevice = true;

  @storage({ key: "devToolsShowArea", state: true })
  private _showArea = true;

  @storage({ key: "devToolsShowLastChanged", state: true })
  private _showLastChanged = false;

  @storage({ key: "devToolsStatesDisplay", state: true })
  private _display: EntityDetailsDisplay = "both";

  @storage({ key: "devToolsStatesYaml", state: true })
  private _yamlMode = false;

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

  @state() private _expanded: ReadonlySet<string> = new Set();

  @state() private _searchMatches?: ReadonlySet<string>;

  /** The row a link opened, scrolled into view when the list first shows. */
  @state() private _pinnedId?: string;

  @state() private _showSources?: boolean;

  @state() private _showColumnFilters = false;

  @state() private _expandedFilter?: string;

  @state() private _entitySources?: EntitySources;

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
    this.hass.loadFragmentTranslation("config");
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
    this._expanded = shown.open ? new Set([shown.open]) : new Set();
    this._pinnedId = shown.open;
  }

  private _writeUrl(debounced = false) {
    const [open] = this._expanded;

    this._queryParams.write(
      toolsStateParamsFromView({
        search: this._search,
        mode: this._mode,
        targets: this._targets,
        sourceFilters: this._sourceFilters,
        columnFilters: this._columnFilters,
        open: this._expanded.size === 1 ? open : undefined,
      }),
      debounced
    );
  }

  // ── Rows ──────────────────────────────────────────────────────────────

  private _rows(): StateRow[] {
    return this._buildRows(
      this._visibleIds(
        this._mode,
        this._states,
        this._registries,
        this._targets,
        this._sourceFilters,
        this._columnFilters,
        this._entitySources,
        this._showDevice && !this.narrow
      ),
      this._states,
      this._registries,
      this._formatters,
      this._showDevice && !this.narrow
    );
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
            this.hass,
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
          interactive: true,
          stateObj,
          name: formatters.formatEntityName(
            stateObj,
            deviceColumnShown ? { type: "entity" } : undefined
          ),
          device: device ? computeDeviceName(device) : undefined,
          area: area ? computeAreaName(area) : undefined,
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
        state: stateObj.state,
        stateTranslated: this._formatters.formatEntityState(stateObj),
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

    const columns: StateListColumns = {
      device: this._showDevice,
      area: this._showArea,
      lastChanged: this._showLastChanged,
    };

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
          <div class="toolbar">
            <ha-input-search
              class="search"
              .label=${localize("ui.panel.config.tools.tabs.states.search")}
              .value=${this._search}
              @input=${this._searchChanged}
              @blur=${this._flushUrl}
            ></ha-input-search>
            <div class="toolbar-row">
              <ha-button-toggle-group
                .buttons=${[
                  {
                    label: localize(
                      "ui.panel.config.tools.tabs.states.mode_targets"
                    ),
                    iconPath: mdiTarget,
                    value: "targets",
                  },
                  {
                    label: localize(
                      "ui.panel.config.tools.tabs.states.mode_columns"
                    ),
                    iconPath: mdiViewColumnOutline,
                    value: "columns",
                  },
                ]}
                ?show-labels=${!this.narrow}
                no-wrap
                .active=${this._mode}
                @value-changed=${this._modeChanged}
              ></ha-button-toggle-group>
              ${
                this._mode === "targets" && (!sourcesShown || this.narrow)
                  ? html`<ha-filter-pane-chip
                      .label=${this._sourcesLabel(shownRows.length, targetCount)}
                      .path=${mdiTuneVariant}
                      .count=${targetCount}
                      .active=${targetCount > 0}
                      @click=${this._toggleSources}
                    ></ha-filter-pane-chip>`
                  : nothing
              }
              ${
                this._mode === "columns" && this.narrow
                  ? html`<ha-filter-pane-chip
                      .label=${localize(
                        "ui.panel.config.tools.tabs.states.filters"
                      )}
                      .path=${mdiViewColumnOutline}
                      .count=${columnFilterCount}
                      .active=${columnFilterCount > 0}
                      @click=${this._openColumnFilters}
                    ></ha-filter-pane-chip>`
                  : nothing
              }
              <span class="spacer"></span>
              ${
                this.narrow
                  ? nothing
                  : html`<span class="count" aria-hidden="true"
                      >${resultCount}</span
                    >`
              }
              ${this._renderViewMenu()}
              ${
                this.narrow
                  ? html`<ha-icon-button
                      .path=${mdiPencil}
                      .label=${localize(
                        "ui.panel.config.tools.tabs.states.set_state"
                      )}
                      @click=${this._openSetStateFromToolbar}
                    ></ha-icon-button>`
                  : html`<ha-button
                      appearance="outlined"
                      @click=${this._openSetStateFromToolbar}
                    >
                      <ha-svg-icon
                        slot="start"
                        .path=${mdiPencil}
                      ></ha-svg-icon>
                      ${localize("ui.panel.config.tools.tabs.states.set_state")}
                    </ha-button>`
              }
            </div>
          </div>
          <tools-state-list
            .rows=${shownRows}
            .expanded=${this._expanded}
            .display=${this._display}
            .yamlMode=${this._yamlMode}
            .columns=${columns}
            .narrow=${this.narrow}
            .pinnedId=${this._pinnedId}
            .columnFilters=${this._mode === "columns" ? this._columnFilters : undefined}
            .columnFilterOptions=${this._columnFilterOptions(rows)}
            @tools-state-toggle=${this._toggleRow}
            @tools-state-set-state=${this._openSetStateFromRow}
            @tools-state-yaml-mode=${this._yamlModeChanged}
            @tools-state-column-filters-changed=${this._columnFiltersChanged}
          ></tools-state-list>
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
      ${
        this.narrow
          ? html`<ha-icon-button
              slot="trigger"
              .path=${mdiEyeOutline}
              .label=${localize("ui.panel.config.tools.tabs.states.view")}
            ></ha-icon-button>`
          : html`<ha-button slot="trigger" appearance="outlined">
              <ha-svg-icon slot="start" .path=${mdiEyeOutline}></ha-svg-icon>
              ${localize("ui.panel.config.tools.tabs.states.view")}
            </ha-button>`
      }
      ${DISPLAYS.map(
        (display) =>
          html`<ha-dropdown-item
            type="checkbox"
            .value=${`display:${display}`}
            .checked=${this._display === display}
          >
            ${localize(`ui.panel.config.tools.tabs.states.show_${display}`)}
          </ha-dropdown-item>`
      )}
      ${
        this.narrow
          ? nothing
          : html`<wa-divider></wa-divider>
              <ha-dropdown-item
                type="checkbox"
                value="column:device"
                .checked=${this._showDevice}
              >
                ${localize("ui.components.entity_details.device")}
              </ha-dropdown-item>
              <ha-dropdown-item
                type="checkbox"
                value="column:area"
                .checked=${this._showArea}
              >
                ${localize("ui.components.entity_details.area")}
              </ha-dropdown-item>
              <ha-dropdown-item
                type="checkbox"
                value="column:lastChanged"
                .checked=${this._showLastChanged}
              >
                ${localize("ui.panel.config.tools.tabs.states.last_changed")}
              </ha-dropdown-item>`
      }
      <wa-divider></wa-divider>
      <ha-dropdown-item value="expand-all">
        <ha-svg-icon slot="icon" .path=${mdiArrowExpandVertical}></ha-svg-icon>
        ${localize("ui.panel.config.tools.tabs.states.expand_all")}
      </ha-dropdown-item>
      <ha-dropdown-item value="collapse-all">
        <ha-svg-icon
          slot="icon"
          .path=${mdiArrowCollapseVertical}
        ></ha-svg-icon>
        ${localize("ui.panel.config.tools.tabs.states.collapse_all")}
      </ha-dropdown-item>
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
    const value = ev.detail.item.value;

    const display = DISPLAYS.find((item) => `display:${item}` === value);

    if (display) {
      this._display = display;
      return;
    }

    if (value === "column:device") {
      this._showDevice = !this._showDevice;
    } else if (value === "column:area") {
      this._showArea = !this._showArea;
    } else if (value === "column:lastChanged") {
      this._showLastChanged = !this._showLastChanged;
    } else if (value === "expand-all" || value === "collapse-all") {
      this._expanded =
        value === "expand-all"
          ? new Set(
              this._shownRows(this._rows(), this._searchMatches).map(
                (row) => row.id
              )
            )
          : new Set();

      this._writeUrl();
    }
  }

  private _toggleRow(ev: HASSDomEvent<{ entityId: string }>) {
    const expanded = new Set(this._expanded);
    const { entityId } = ev.detail;

    if (!expanded.delete(entityId)) {
      expanded.add(entityId);
    }

    this._expanded = expanded;
    this._writeUrl();
  }

  private _yamlModeChanged(ev: HASSDomEvent<{ yamlMode: boolean }>) {
    this._yamlMode = ev.detail.yamlMode;
  }

  private _openSetStateFromRow(
    ev: HASSDomEvent<{ entityId: string; anchor: Element }>
  ) {
    showToolsSetStateDialog(
      this,
      { entityId: ev.detail.entityId },
      ev.detail.anchor
    );
  }

  private _openSetStateFromToolbar(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    showToolsSetStateDialog(this, {}, ev.currentTarget);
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
          gap: var(--ha-space-3);
          padding: var(--ha-space-4);
          box-sizing: border-box;
        }

        :host([narrow]) .content-column {
          padding: var(--ha-space-2);
          gap: var(--ha-space-2);
        }

        .toolbar {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          flex: none;
        }

        .search {
          flex: 1;
          min-width: 0;
          --ha-input-padding-bottom: 0;
        }

        .toolbar-row {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          flex: none;
          min-width: 0;
        }

        :host([narrow]) .toolbar {
          flex-wrap: wrap;
        }

        :host([narrow]) .search,
        :host([narrow]) .toolbar-row {
          flex: 1 1 100%;
        }

        .spacer {
          flex: 1;
        }

        .count {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
          white-space: nowrap;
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
