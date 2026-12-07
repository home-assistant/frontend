import { ResizeController } from "@lit-labs/observers/resize-controller";
import type { ContextType } from "@lit/context";
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiInformationOutline,
  mdiMenuDown,
  mdiPencil,
} from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { storage } from "../../../../common/decorators/storage";
import {
  fireEvent,
  type HASSDomCurrentTargetEvent,
  type HASSDomEvent,
} from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/data-table/ha-data-table";
import type {
  DataTableColumnContainer,
  RowClickedEvent,
  SortingChangedEvent,
  SortingDirection,
} from "../../../../components/data-table/ha-data-table";
import type { EntityDetailsDisplay } from "../../../../components/entity/ha-entity-details";
import "../../../../components/chips/ha-assist-chip";
import "../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../components/ha-dropdown";
import "../../../../components/ha-dropdown-item";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-relative-time";
import "../../../../components/ha-svg-icon";
import { internationalizationContext } from "../../../../data/context";
import "./tools-state-column-filters";
import type { StateColumnFilterOptions } from "./tools-state-column-filters";
import type { StateColumnFilters } from "./tools-state-filter";

/** One row of the States tool's table. */
export interface StateRow {
  /** The entity ID, which keys the row. */
  id: string;
  stateObj: HassEntityState;
  /** The name shown in the Entity column. */
  name: string;
  state: string;
  stateTranslated: string;
  device?: string;
  area?: string;
  lastChanged: string;
}

/** Which optional columns show. */
export interface StateListColumns {
  device: boolean;
  area: boolean;
  lastChanged: boolean;
}

interface StateListSort {
  column?: string;
  direction: SortingDirection;
}

// The table needs this much width before it shows each optional column
const COLUMN_MIN_WIDTH: Record<keyof StateListColumns, number> = {
  area: 600,
  device: 900,
  lastChanged: 1100,
};

const renderText = (
  main: string,
  raw: string,
  display: EntityDetailsDisplay
): TemplateResult => {
  if (display === "raw") {
    return html`<div class="primary">
      <code style="font-family: var(--ha-font-family-code)">${raw}</code>
    </div>`;
  }

  return html`<div class="primary">${main}</div>
    ${
      display === "both" && main !== raw
        ? html`<div class="secondary">
            <code style="font-family: var(--ha-font-family-code)">${raw}</code>
          </div>`
        : nothing
    }`;
};

/**
 * The States tool's table, with the Columns mode filters in a row above it.
 * Pressing a row opens its details.
 *
 * @fires tools-state-open - A row was pressed, to show its details.
 * @fires tools-state-set-state - A row's Set state button was pressed.
 */
@customElement("tools-state-list")
export class ToolsStateList extends LitElement {
  @property({ attribute: false }) public rows: StateRow[] = [];

  @property() public display: EntityDetailsDisplay = "both";

  /** The columns turned on in the View menu. */
  @property({ attribute: false }) public columns: StateListColumns = {
    device: true,
    area: true,
    lastChanged: false,
  };

  @property({ type: Boolean, reflect: true }) public narrow = false;

  /** The Columns mode filters, shown above the table on wide screens. */
  @property({ attribute: false }) public columnFilters?: StateColumnFilters;

  @property({ attribute: false })
  public columnFilterOptions: StateColumnFilterOptions = {
    state: [],
    device: [],
    area: [],
  };

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @storage({ key: "devToolsStatesSort", state: true })
  private _sort: StateListSort = { direction: null };

  private _width = new ResizeController(this, {
    callback: (entries) => entries[0]?.contentRect.width ?? 0,
  });

  /**
   * The optional columns that show, given the View menu and the table's
   * width, so a tablet that counts as narrow still shows what fits.
   */
  private _shownColumns = memoizeOne(
    (columns: StateListColumns, width: number): StateListColumns => ({
      device: columns.device && width >= COLUMN_MIN_WIDTH.device,
      area: columns.area && width >= COLUMN_MIN_WIDTH.area,
      lastChanged: columns.lastChanged && width >= COLUMN_MIN_WIDTH.lastChanged,
    })
  );

  private _tableColumns = memoizeOne(
    (
      localize: LocalizeFunc,
      display: EntityDetailsDisplay,
      shown: StateListColumns
    ): DataTableColumnContainer<StateRow> => ({
      name: {
        title: localize("ui.panel.config.tools.tabs.states.entity"),
        main: true,
        sortable: true,
        valueColumn: display === "raw" ? "id" : "name",
        flex: 2,
        template: (row) => renderText(row.name, row.id, display),
      },
      state: {
        title: localize("ui.panel.config.tools.tabs.states.state"),
        sortable: true,
        showNarrow: true,
        valueColumn: display === "raw" ? "state" : "stateTranslated",
        template: (row) => renderText(row.stateTranslated, row.state, display),
      },
      device: {
        title: localize("ui.components.entity_details.device"),
        sortable: true,
        hidden: !shown.device,
        flex: 1.4,
      },
      area: {
        title: localize("ui.components.entity_details.area"),
        sortable: true,
        hidden: !shown.area,
      },
      lastChanged: {
        title: localize("ui.panel.config.tools.tabs.states.last_changed"),
        sortable: true,
        hidden: !shown.lastChanged,
        template: (row) =>
          html`<ha-relative-time
            .datetime=${row.lastChanged}
            capitalize
          ></ha-relative-time>`,
      },
      setState: {
        title: "",
        label: localize("ui.panel.config.tools.tabs.states.set_state"),
        type: "icon-button",
        template: (row) =>
          html`<ha-icon-button
            .path=${mdiPencil}
            .label=${localize("ui.panel.config.tools.tabs.states.set_state")}
            .entityId=${row.id}
            @click=${this._setStateClicked}
          ></ha-icon-button>`,
      },
      moreInfo: {
        title: "",
        label: localize("ui.panel.config.tools.tabs.states.more_info"),
        type: "icon-button",
        template: (row) =>
          html`<ha-icon-button
            .path=${mdiInformationOutline}
            .label=${localize("ui.panel.config.tools.tabs.states.more_info")}
            .entityId=${row.id}
            @click=${this._moreInfoClicked}
          ></ha-icon-button>`,
      },
    })
  );

  protected render() {
    const localize = this._i18n.localize;
    const shown = this._shownColumns(this.columns, this._width.value ?? 0);
    const columns = this._tableColumns(localize, this.display, shown);

    return html`
      ${
        this.columnFilters && !this.narrow
          ? html`<tools-state-column-filters
              class="filters"
              layout="line"
              .filters=${this.columnFilters}
              .options=${this.columnFilterOptions}
            ></tools-state-column-filters>`
          : nothing
      }
      <ha-data-table
        clickable
        .narrow=${this.narrow}
        .columns=${columns}
        .data=${this.rows}
        .noDataText=${localize("ui.panel.config.tools.tabs.states.no_matches")}
        .sortColumn=${this._sort.column}
        .sortDirection=${this._sort.direction}
        @row-click=${this._rowClicked}
        @sorting-changed=${this._sortingChanged}
      >
        ${this.narrow ? this._renderNarrowHeaderRow(columns) : nothing}
      </ha-data-table>
    `;
  }

  // Phones get a Sort by menu instead of column headings, as data table pages
  // do
  private _renderNarrowHeaderRow(columns: DataTableColumnContainer<StateRow>) {
    const sortColumn = this._sort.column
      ? columns[this._sort.column]
      : undefined;

    return html`<div slot="header-row" class="narrow-header-row">
      <ha-dropdown @wa-select=${this._sortBySelected}>
        <ha-assist-chip
          slot="trigger"
          .label=${this._i18n.localize(
            "ui.components.subpage-data-table.sort_by",
            { sortColumn: sortColumn ? ` ${sortColumn.title}` : "" }
          )}
        >
          <ha-svg-icon slot="trailing-icon" .path=${mdiMenuDown}></ha-svg-icon>
        </ha-assist-chip>
        ${Object.entries(columns).map(([id, column]) =>
          // Only the columns phones show
          column.sortable && (column.main || column.showNarrow)
            ? html`<ha-dropdown-item .value=${id}>
                ${
                  this._sort.column === id
                    ? html`<ha-svg-icon
                        slot="end"
                        .path=${
                          this._sort.direction === "desc"
                            ? mdiArrowDown
                            : mdiArrowUp
                        }
                      ></ha-svg-icon>`
                    : nothing
                }
                ${column.title}
              </ha-dropdown-item>`
            : nothing
        )}
      </ha-dropdown>
    </div>`;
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

  private _rowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    fireEvent(this, "tools-state-open", { entityId: ev.detail.id });
  }

  private _sortingChanged(ev: HASSDomEvent<SortingChangedEvent>) {
    this._sort = { column: ev.detail.column, direction: ev.detail.direction };
  }

  private _setStateClicked(
    ev: HASSDomCurrentTargetEvent<HTMLElement & { entityId: string }>
  ) {
    fireEvent(this, "tools-state-set-state", {
      entityId: ev.currentTarget.entityId,
    });
  }

  private _moreInfoClicked(
    ev: HASSDomCurrentTargetEvent<HTMLElement & { entityId: string }>
  ) {
    fireEvent(this, "hass-more-info", { entityId: ev.currentTarget.entityId });
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
      background-color: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-border-radius-lg);
      overflow: hidden;
    }

    .filters {
      flex: none;
      padding: var(--ha-space-3) var(--ha-space-4);
      border-bottom: 1px solid var(--divider-color);
    }

    ha-data-table {
      flex: 1;
      min-height: 0;
      height: auto;
      --data-table-border-width: 0;
    }

    .narrow-header-row {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      width: 100%;
      padding-inline: var(--ha-space-2);
      box-sizing: border-box;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state-list": ToolsStateList;
  }

  interface HASSDomEvents {
    "tools-state-open": { entityId: string };
    "tools-state-set-state": { entityId: string };
  }
}
