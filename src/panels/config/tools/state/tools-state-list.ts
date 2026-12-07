import type { ContextType } from "@lit/context";
import { mdiInformationOutline, mdiPencil } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import {
  fireEvent,
  type HASSDomCurrentTargetEvent,
  type HASSDomEvent,
} from "../../../../common/dom/fire_event";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import "../../../../components/data-table/ha-data-table";
import type {
  DataTableColumnContainer,
  RowClickedEvent,
  SortingDirection,
} from "../../../../components/data-table/ha-data-table";
import { showDataTableSettingsDialog } from "../../../../components/data-table/show-dialog-data-table-settings";
import type { EntityDetailsDisplay } from "../../../../components/entity/ha-entity-details";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-relative-time";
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

/** How the table is sorted, kept by the page. */
export interface StateListSort {
  column?: string;
  direction: SortingDirection;
}

const COLUMN_LABELS = {
  name: "ui.panel.config.tools.tabs.states.entity",
  state: "ui.panel.config.tools.tabs.states.state",
  device: "ui.components.entity_details.device",
  area: "ui.components.entity_details.area",
  lastChanged: "ui.panel.config.tools.tabs.states.last_changed",
} as const satisfies Record<string, LocalizeKeys>;

/** The columns that sort, with their headings, in their default order. */
export const STATE_LIST_SORT_COLUMNS = Object.entries(COLUMN_LABELS).map(
  ([id, label]) => ({ id, label })
);

/** The columns phones show, and so the only ones they sort by. */
export const STATE_LIST_NARROW_COLUMNS = ["name", "state"];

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
 * The States tool's table, with the Columns mode filters above it.
 * Pressing a row opens its details.
 *
 * @slot narrow-toolbar - Controls that replace the column headings on phones.
 * @fires tools-state-open - A row was pressed, to show its details.
 * @fires tools-state-set-state - A row's Set state button was pressed.
 * @fires tools-state-columns-changed - The column settings changed.
 * @fires sorting-changed - A heading was pressed, from the data table.
 */
@customElement("tools-state-list")
export class ToolsStateList extends LitElement {
  @property({ attribute: false }) public rows: StateRow[] = [];

  @property() public display: EntityDetailsDisplay = "both";

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public hiddenColumns?: string[];

  @property({ attribute: false }) public columnOrder?: string[];

  @property({ attribute: false }) public sortColumn?: string;

  @property({ attribute: false }) public sortDirection: SortingDirection = null;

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

  /** Open the data table's settings, to show, hide and order the columns. */
  public openSettings() {
    showDataTableSettingsDialog(this, {
      columns: this._columns(this._i18n.localize, this.display),
      hiddenColumns: this.hiddenColumns,
      columnOrder: this.columnOrder,
      onUpdate: (columnOrder, hiddenColumns) => {
        fireEvent(this, "tools-state-columns-changed", {
          columnOrder,
          hiddenColumns,
        });
      },
    });
  }

  private _columns = memoizeOne(
    (
      localize: LocalizeFunc,
      display: EntityDetailsDisplay
    ): DataTableColumnContainer<StateRow> => ({
      name: {
        title: localize(COLUMN_LABELS.name),
        main: true,
        sortable: true,
        valueColumn: display === "raw" ? "id" : "name",
        flex: 2,
        template: (row) => renderText(row.name, row.id, display),
      },
      state: {
        title: localize(COLUMN_LABELS.state),
        sortable: true,
        showNarrow: true,
        valueColumn: display === "raw" ? "state" : "stateTranslated",
        template: (row) => renderText(row.stateTranslated, row.state, display),
      },
      device: {
        title: localize(COLUMN_LABELS.device),
        sortable: true,
        flex: 1.4,
      },
      area: {
        title: localize(COLUMN_LABELS.area),
        sortable: true,
      },
      lastChanged: {
        title: localize(COLUMN_LABELS.lastChanged),
        sortable: true,
        defaultHidden: true,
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
        lastFixed: true,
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
        lastFixed: true,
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
        .columns=${this._columns(localize, this.display)}
        .data=${this.rows}
        .noDataText=${localize("ui.panel.config.tools.tabs.states.no_matches")}
        .hiddenColumns=${this.hiddenColumns}
        .columnOrder=${this.columnOrder}
        .sortColumn=${this.sortColumn}
        .sortDirection=${this.sortDirection}
        @row-click=${this._rowClicked}
      >
        ${
          this.narrow
            ? html`<div slot="header-row" class="narrow-header-row">
                <slot name="narrow-toolbar"></slot>
              </div>`
            : nothing
        }
      </ha-data-table>
    `;
  }

  private _rowClicked(ev: HASSDomEvent<RowClickedEvent>) {
    fireEvent(this, "tools-state-open", { entityId: ev.detail.id });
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
      /* Same insets as the content padding of ha-top-app-bar-fixed */
      --data-table-inset-right: var(--safe-area-inset-right, 0px);
    }

    :host([narrow]) ha-data-table {
      --data-table-inset-left: var(--safe-area-inset-left, 0px);
    }

    .narrow-header-row {
      display: flex;
      width: 100%;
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
    "tools-state-columns-changed": {
      columnOrder?: string[];
      hiddenColumns?: string[];
    };
  }
}
