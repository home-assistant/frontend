import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import {
  fireEvent,
  type HASSDomEvent,
} from "../../../../common/dom/fire_event";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../common/translations/localize";
import "../../../../components/data-table/ha-data-table";
import type {
  DataTableColumnContainer,
  HaDataTable,
  RowClickedEvent,
  SortingDirection,
} from "../../../../components/data-table/ha-data-table";
import { showDataTableSettingsDialog } from "../../../../components/data-table/show-dialog-data-table-settings";
import { internationalizationContext } from "../../../../data/context";

/** Only text, so sorting in the worker copies little. */
export interface StateRow {
  id: string;
  name: string;
  state: string;
  stateTranslated: string;
  device?: string;
  area?: string;
  /** Every attribute as `key: value` lines, only while that column shows. */
  attributes?: string;
}

export interface StateListSort {
  column?: string;
  direction: SortingDirection;
}

const COLUMN_LABELS = {
  name: "ui.panel.config.tools.tabs.states.entity",
  entityId: "ui.panel.config.generic.headers.entity_id",
  state: "ui.panel.config.tools.tabs.states.state",
  rawState: "ui.panel.config.tools.tabs.states.raw_state",
  device: "ui.components.entity_details.device",
  area: "ui.components.entity_details.area",
} as const satisfies Record<string, LocalizeKeys>;

export const STATE_LIST_SORT_COLUMNS = Object.entries(COLUMN_LABELS).map(
  ([id, label]) => ({ id, label })
);

// Cells render in the data table's shadow root, which the styles here don't
// reach, so their content carries its own
const CODE_STYLE = "font-family: var(--ha-font-family-code);";

// Keeps the line breaks between attributes, as the data table asks of content
// that has them
const ATTRIBUTES_STYLE = `${CODE_STYLE} font-size: var(--ha-font-size-s); white-space: pre-wrap;`;

/** Columns hidden until turned on in the column settings. */
const DEFAULT_HIDDEN_COLUMNS = ["entityId", "rawState", "attributes"];

/** Whether a column shows, by the same rule as `ha-data-table`. */
export const stateListColumnShown = (
  column: string,
  hiddenColumns: readonly string[] | undefined,
  columnOrder: readonly string[] | undefined
): boolean => {
  const defaultHidden = DEFAULT_HIDDEN_COLUMNS.includes(column);

  if (!columnOrder?.includes(column)) {
    return !defaultHidden;
  }

  return !(hiddenColumns?.includes(column) ?? defaultHidden);
};

/**
 * @slot narrow-toolbar - Controls that replace the column headings on phones.
 * @fires tools-state-open - A row was pressed, to show its details.
 * @fires tools-state-columns-changed - The column settings changed.
 * @fires sorting-changed - A heading was pressed, from the data table.
 */
@customElement("tools-state-list")
export class ToolsStateList extends LitElement {
  @property({ attribute: false }) public rows: StateRow[] = [];

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public hiddenColumns?: string[];

  @property({ attribute: false }) public columnOrder?: string[];

  /** The entity open in the sidebar, marked in the table */
  @property({ attribute: false }) public openEntityId?: string;

  @property({ attribute: false }) public sortColumn?: string;

  @property({ attribute: false }) public sortDirection: SortingDirection = null;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @query("ha-data-table") private _table?: HaDataTable;

  public async focusRow(entityId: string) {
    await this.updateComplete;
    await this._table?.updateComplete;
    this._table?.focusRow(entityId);
  }

  public openSettings() {
    const columns = this._columns(this._i18n.localize);
    // Saved settings can still name columns the table no longer has, which
    // the settings dialog can't handle
    showDataTableSettingsDialog(this, {
      columns,
      hiddenColumns: this.hiddenColumns?.filter((column) => column in columns),
      columnOrder: this.columnOrder?.filter((column) => column in columns),
      onUpdate: (columnOrder, hiddenColumns) => {
        fireEvent(this, "tools-state-columns-changed", {
          columnOrder,
          hiddenColumns,
        });
      },
    });
  }

  private _columns = memoizeOne(
    (localize: LocalizeFunc): DataTableColumnContainer<StateRow> => ({
      // Without a template, phones show the other visible columns under it
      name: {
        title: localize(COLUMN_LABELS.name),
        main: true,
        sortable: true,
        flex: 2,
      },
      entityId: {
        title: localize(COLUMN_LABELS.entityId),
        sortable: true,
        defaultHidden: true,
        valueColumn: "id",
        flex: 2,
        template: (row) => html`<code style=${CODE_STYLE}>${row.id}</code>`,
      },
      state: {
        title: localize(COLUMN_LABELS.state),
        sortable: true,
        showNarrow: true,
        valueColumn: "stateTranslated",
        // The table shows a column's own key, so the translated state needs this
        template: (row) => row.stateTranslated,
      },
      rawState: {
        title: localize(COLUMN_LABELS.rawState),
        sortable: true,
        defaultHidden: true,
        valueColumn: "state",
        template: (row) => html`<code style=${CODE_STYLE}>${row.state}</code>`,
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
      attributes: {
        title: localize("ui.panel.config.tools.tabs.states.attributes"),
        defaultHidden: true,
        wrap: true,
        flex: 2,
        template: (row) =>
          row.attributes
            ? html`<code style=${ATTRIBUTES_STYLE}>${row.attributes}</code>`
            : nothing,
      },
    })
  );

  protected render() {
    const localize = this._i18n.localize;

    return html`
      <ha-data-table
        clickable
        .flexibleRowHeight=${stateListColumnShown(
          "attributes",
          this.hiddenColumns,
          this.columnOrder
        )}
        .narrow=${this.narrow}
        .columns=${this._columns(localize)}
        .data=${this.rows}
        .noDataText=${localize("ui.panel.config.tools.tabs.states.no_matches")}
        .hiddenColumns=${this.hiddenColumns}
        .columnOrder=${this.columnOrder}
        .activeRowId=${this.openEntityId}
        .sortColumn=${this.sortColumn}
        .sortDirection=${this.sortDirection}
        @row-click=${this._rowClicked}
      >
        <div slot="header"></div>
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

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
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
    "tools-state-columns-changed": {
      columnOrder?: string[];
      hiddenColumns?: string[];
    };
  }
}
