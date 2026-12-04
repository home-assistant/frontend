import { ResizeController } from "@lit-labs/observers/resize-controller";
import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { customElement, property, query } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { EntityDetailsDisplay } from "../../../../components/entity/ha-entity-details";
import "../../../../components/item/ha-list-item-base";
import "../../../../components/list/ha-list-virtualized";
import type {
  HaListVirtualized,
  HaListVirtualizedItem,
} from "../../../../components/list/ha-list-virtualized";
import { internationalizationContext } from "../../../../data/context";
import "./tools-state-column-filters";
import type {
  StateColumnFilterField,
  StateColumnFilterOptions,
} from "./tools-state-column-filters";
import type { StateColumnFilters } from "./tools-state-filter";
import "./tools-state-row";
import type { StateListColumns, StateRow } from "./tools-state-row";

export type { StateListColumns, StateRow } from "./tools-state-row";

// The list needs this much width before it shows each optional column
const COLUMN_MIN_WIDTH: Record<keyof StateListColumns, number> = {
  area: 600,
  device: 900,
  lastChanged: 1100,
};

/**
 * The States tool's list: a header with the column names, and one
 * virtualised row per entity, which opens to show its details.
 *
 * @fires tools-state-toggle - A row was opened or closed, from Enter on a row.
 */
@customElement("tools-state-list")
export class ToolsStateList extends LitElement {
  @property({ attribute: false }) public rows: StateRow[] = [];

  @property({ attribute: false }) public expanded: ReadonlySet<string> =
    new Set();

  @property() public display: EntityDetailsDisplay = "both";

  @property({ type: Boolean, attribute: "yaml-mode" }) public yamlMode = false;

  /** The columns turned on in the View menu. */
  @property({ attribute: false }) public columns: StateListColumns = {
    device: true,
    area: true,
    lastChanged: false,
  };

  @property({ type: Boolean, reflect: true }) public narrow = false;

  /** A row to scroll to when the list first shows, like one a link opens. */
  @property({ attribute: false }) public pinnedId?: string;

  /** The Columns mode filters, shown in the header on wide screens. */
  @property({ attribute: false }) public columnFilters?: StateColumnFilters;

  @property({ attribute: false })
  public columnFilterOptions: StateColumnFilterOptions = {
    state: [],
    device: [],
    area: [],
  };

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @query("ha-list-virtualized") private _virtualList?: HaListVirtualized;

  private _width = new ResizeController(this, {
    callback: (entries) => entries[0]?.contentRect.width ?? 0,
  });

  /**
   * The optional columns that show, given the View menu and the list's
   * width, so a tablet that counts as narrow still shows what fits.
   */
  private _shownColumns = memoizeOne(
    (columns: StateListColumns, width: number): StateListColumns => ({
      device: columns.device && width >= COLUMN_MIN_WIDTH.device,
      area: columns.area && width >= COLUMN_MIN_WIDTH.area,
      lastChanged: columns.lastChanged && width >= COLUMN_MIN_WIDTH.lastChanged,
    })
  );

  private _gridColumns = memoizeOne(
    (shown: StateListColumns, narrow: boolean): string =>
      [
        narrow ? "32px" : "40px",
        "minmax(0, 2.2fr)",
        "minmax(0, 1fr)",
        shown.device ? "minmax(0, 1.4fr)" : undefined,
        shown.area ? "minmax(0, 1fr)" : undefined,
        shown.lastChanged ? "minmax(0, 1fr)" : undefined,
        // Narrow screens put the row's buttons in the open row instead
        narrow ? undefined : "120px",
      ]
        .filter(Boolean)
        .join(" ")
  );

  private _pinIndex = memoizeOne(
    (rows: StateRow[], pinnedId: string | undefined): number | undefined => {
      const index = pinnedId
        ? rows.findIndex((row) => row.id === pinnedId)
        : -1;

      // The first row is already in view, and pinning it misplaces it once
      // it opens
      return index > 0 ? index : undefined;
    }
  );

  private _rowsById = memoizeOne(
    (rows: StateRow[]) => new Map(rows.map((row) => [row.id, row]))
  );

  protected render() {
    const shown = this._shownColumns(this.columns, this._width.value ?? 0);

    const style = styleMap({
      "--tools-state-columns": this._gridColumns(shown, this.narrow),
    });

    const localize = this._i18n.localize;

    return html`
      <div class="header" style=${style}>
        <div class="grid">
          <div></div>
          <div>${localize("ui.panel.config.tools.tabs.states.entity")}</div>
          <div>${localize("ui.panel.config.tools.tabs.states.state")}</div>
          ${
            shown.device
              ? html`<div>
                  ${localize("ui.components.entity_details.device")}
                </div>`
              : nothing
          }
          ${
            shown.area
              ? html`<div>
                  ${localize("ui.components.entity_details.area")}
                </div>`
              : nothing
          }
          ${
            shown.lastChanged
              ? html`<div>
                  ${localize("ui.panel.config.tools.tabs.states.last_changed")}
                </div>`
              : nothing
          }
          ${this.narrow ? nothing : html`<div></div>`}
        </div>
        ${
          this.columnFilters && !this.narrow
            ? this._renderColumnFilters(shown, this.columnFilters)
            : nothing
        }
      </div>
      ${
        this.rows.length
          ? html`<ha-list-virtualized
              style=${style}
              pin-block="start"
              .pinIndex=${this._pinIndex(this.rows, this.pinnedId)}
              .rows=${this.rows}
              .rowRenderer=${this._renderRow(shown)}
              @ha-list-activated=${this._rowActivated}
            ></ha-list-virtualized>`
          : html`<div class="empty">
              ${localize("ui.panel.config.tools.tabs.states.no_matches")}
            </div>`
      }
    `;
  }

  protected updated() {
    // Rows read `expanded`, `display` and the columns, which are not part of
    // `rows`
    this._virtualList?.requestRowsUpdate();
  }

  // Filters for shown columns sit under their headings; Attributes and the
  // filters of hidden columns go on a line below
  private _renderColumnFilters(
    shown: StateListColumns,
    filters: StateColumnFilters
  ) {
    const gridFields: StateColumnFilterField[] = [
      "spacer",
      "entity",
      "state",
      ...(shown.device ? (["device"] as const) : []),
      ...(shown.area ? (["area"] as const) : []),
      ...(shown.lastChanged ? (["spacer"] as const) : []),
      "spacer",
    ];

    const lineFields: StateColumnFilterField[] = [
      "attribute",
      ...(shown.device ? [] : (["device"] as const)),
      ...(shown.area ? [] : (["area"] as const)),
    ];

    return html`<div class="grid filters">
        <tools-state-column-filters
          layout="grid"
          .fields=${gridFields}
          .filters=${filters}
          .options=${this.columnFilterOptions}
        ></tools-state-column-filters>
      </div>
      <tools-state-column-filters
        class="filter-line"
        layout="line"
        .fields=${lineFields}
        .filters=${filters}
        .options=${this.columnFilterOptions}
      ></tools-state-column-filters>`;
  }

  // A new function when the shown columns change, so rows render again
  private _renderRow = memoizeOne(
    (shown: StateListColumns) =>
      (item: HaListVirtualizedItem): TemplateResult | typeof nothing => {
        const row = this._rowsById(this.rows).get(item.id);

        if (!row) {
          return nothing;
        }

        return html`<ha-list-item-base interactive data-entity-id=${row.id}>
          <tools-state-row
            slot="content"
            .row=${row}
            .open=${this.expanded.has(row.id)}
            .display=${this.display}
            .yamlMode=${this.yamlMode}
            .columns=${shown}
            .narrow=${this.narrow}
          ></tools-state-row>
        </ha-list-item-base>`;
      }
  );

  private _rowActivated(ev: CustomEvent<{ item: HTMLElement }>) {
    const entityId = ev.detail.item.dataset.entityId;

    if (entityId) {
      fireEvent(this, "tools-state-toggle", { entityId });
    }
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

    .header {
      flex: none;
      border-bottom: 1px solid var(--divider-color);
      font-size: var(--ha-font-size-s);
      font-weight: var(--ha-font-weight-medium);
      color: var(--secondary-text-color);
    }

    .grid {
      display: grid;
      grid-template-columns: var(--tools-state-columns);
      align-items: center;
      column-gap: var(--ha-space-2);
      padding-inline: var(--ha-space-2);
      min-height: 40px;
    }

    :host([narrow]) .grid {
      padding-inline: var(--ha-space-1) var(--ha-space-2);
    }

    .filters {
      align-items: end;
      padding-block-end: var(--ha-space-2);
    }

    .filter-line {
      padding: 0 var(--ha-space-2) var(--ha-space-2) 48px;
    }

    ha-list-virtualized {
      flex: 1;
      min-height: 0;
      /* The rows lay themselves out */
      --ha-row-item-padding-block: 0;
      --ha-row-item-padding-inline: 0;
      --ha-row-item-gap: 0;
      --ha-row-item-min-height: 0;
    }

    .empty {
      padding: var(--ha-space-6) var(--ha-space-4);
      text-align: center;
      color: var(--secondary-text-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state-list": ToolsStateList;
  }
}
