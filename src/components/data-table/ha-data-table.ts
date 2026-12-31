import type {
  LitVirtualizer,
  VisibilityChangedEvent,
} from "@lit-labs/virtualizer";
import type { ContextType } from "@lit/context";
import {
  mdiArrowCollapseHorizontal,
  mdiArrowDown,
  mdiArrowExpandHorizontal,
  mdiArrowUp,
  mdiChevronLeft,
  mdiChevronRight,
  mdiChevronUp,
  mdiRestore,
  mdiTableColumnWidth,
  mdiTableRefresh,
} from "@mdi/js";
import deepClone from "deep-clone-simple";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import {
  customElement,
  eventOptions,
  property,
  query,
  queryAll,
  state,
} from "lit/decorators";
import type { DirectiveResult } from "lit/directive";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { join } from "lit/directives/join";
import { keyed } from "lit/directives/keyed";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { STRINGS_SEPARATOR_DOT } from "../../common/const";
import {
  ScrollFadeController,
  scrollFadeStyles,
} from "../../common/controllers/scroll-fade-controller";
import { restoreScroll } from "../../common/decorators/restore-scroll";
import { deepActiveElement } from "../../common/dom/deep-active-element";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomEvent,
  HASSDomTargetEvent,
} from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import { stringCompare } from "../../common/string/compare";
import type { LocalizeFunc } from "../../common/translations/localize";
import { debounce } from "../../common/util/debounce";
import { groupBy } from "../../common/util/group-by";
import { throttle } from "../../common/util/throttle";
import {
  internationalizationContext,
  reducedMotionContext,
} from "../../data/context";
import type { FrontendLocaleData } from "../../data/translation";
import { haStyleScrollbar } from "../../resources/styles";
import { loadVirtualizer } from "../../resources/virtualizer";
import { DataTableFlowLayout } from "./data-table-flow-layout";
import "../animation/ha-fade-in";
import "../ha-alert";
import "../ha-button";
import "../ha-checkbox";
import type { HaCheckbox } from "../ha-checkbox";
import "../ha-icon-button";
import "../ha-resize-handle";
import type { HaResizeHandle, HaResizeMenuItem } from "../ha-resize-handle";
import "../skeleton/ha-skeleton-icon";
import "../skeleton/ha-skeleton-text";
import { skeletonOr } from "../skeleton/skeleton-arrival";
import "../ha-svg-icon";
import "../input/ha-input-search";
import { filterData, sortData } from "./sort-filter";

export interface RowClickedEvent {
  id: string;
}

export interface SelectionChangedEvent {
  value: string[];
}

export interface CollapsedChangedEvent {
  value: string[];
}

/** Column widths someone set, in CSS pixels, by column id. */
export type DataTableColumnWidths = Record<string, number>;

export interface ColumnWidthsChangedEvent {
  value: DataTableColumnWidths;
}

export interface SortingChangedEvent {
  column: string;
  direction: SortingDirection;
  // Set when a link sorted the table, not the user
  link?: boolean;
}

export type SortingDirection = "desc" | "asc" | null;

export type DataTableColumnContainer<T = any> = Record<
  string,
  DataTableColumnData<T>
>;

export interface DataTableSortColumnData {
  sortable?: boolean;
  filterable?: boolean;
  filterKey?: string;
  valueColumn?: string;
  direction?: SortingDirection;
  groupable?: boolean;
  // Name in the `sort` and `group` URL params, grouping is only kept with one
  urlName?: string;
  moveable?: boolean;
  hideable?: boolean;
  defaultHidden?: boolean;
  showNarrow?: boolean;
}

export interface DataTableColumnData<T = any> extends DataTableSortColumnData {
  // In clickable tables the main value is rendered inside a button, so its
  // template must not contain interactive elements
  main?: boolean;
  title: TemplateResult | string;
  label?: TemplateResult | string;
  type?:
    | "numeric"
    | "ip"
    | "icon"
    | "icon-button"
    | "overflow"
    | "overflow-menu"
    | "flex";
  template?: (
    row: T
  ) => TemplateResult | DirectiveResult | string | typeof nothing;
  extraTemplate?: (row: T) => TemplateResult | string | typeof nothing;
  minWidth?: string;
  maxWidth?: string;
  flex?: number;
  forceLTR?: boolean;
  hidden?: boolean;
  lastFixed?: boolean;
  /** With `flexibleRowHeight`, the cell wraps its text over several lines. */
  wrap?: boolean;
  /** With `resizableColumns`, whether someone can resize it. Defaults to true. */
  resizable?: boolean;
}

export type ClonedDataTableColumnData = Omit<DataTableColumnData, "title"> & {
  title?: TemplateResult | string;
};

export interface DataTableRowData {
  [key: string]: any;
  selectable?: boolean;
}

export type SortableColumnContainer = Record<string, ClonedDataTableColumnData>;

// Renders the actions at the end of a group's header, they don't toggle the
// group. Gets the group's rows that match the search, also while the group is
// collapsed. Return `ha-icon-button`s with a label. They get the rows' icon
// colour and size by default, which `--data-table-group-actions-color`,
// `--data-table-group-actions-button-size` and
// `--data-table-group-actions-icon-size` change for all of them; style a
// button itself for its own colour or size. Not a slot per group, as WebKit
// is slow to add and remove slots while the rows scroll.
export type DataTableGroupActions = (
  group: string,
  rows: DataTableRowData[]
) => TemplateResult | typeof nothing;

const UNDEFINED_GROUP_KEY = "zzzzz_undefined";

// The group a row's value of the group column puts it in. Rows without a value
// share a reserved group, sorted to the bottom.
const dataTableGroupKey = (
  value: string | number | boolean | null | undefined
) => {
  const key = String(value);

  return key === "undefined" ? UNDEFINED_GROUP_KEY : key;
};
const AUTO_FOCUS_ALLOWED_ACTIVE_TAGS = ["BODY", "HTML", "HOME-ASSISTANT"];

// Default row height, used to fill the viewport with skeleton rows.
const ROW_HEIGHT = 52;

// How far an arrow key resizes a column, and with Shift
const RESIZE_STEP = 16;
const RESIZE_BIG_STEP = 64;

// How far the resize menu's Wider and Narrower move a column
const RESIZE_MENU_STEP = 32;

// The widest a column can be set to
const RESIZE_MAX_WIDTH = 1200;

// Room the sort arrow takes beside a heading, as the heading's text moves
// aside for it when sorted or hovered
const SORT_ARROW_ROOM = 24;

// How far a scroll button scrolls: most of the view, so a little stays in
// sight
const SCROLL_BUTTON_STEP = 0.85;

// The selection checkbox's key among the pinned columns, as it isn't a column
const CHECKBOX_PIN_KEY = "__checkbox";

// Pinned columns scroll with the rest when they'd leave less than this for
// the columns beside them, so both scroll buttons and a column still fit
const PIN_SCROLL_ROOM = 96;

// Columns whose width comes from their type
const FIXED_WIDTH_TYPES: DataTableColumnData["type"][] = [
  "icon",
  "icon-button",
  "overflow-menu",
];

/**
 * The text's own width, unrounded: `scrollWidth` rounds to a whole pixel,
 * and a heading a fraction wider than its box still gets cut off.
 */
const textWidth = (element: Element) => {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect().width;
};

@customElement("ha-data-table")
export class HaDataTable extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ type: Object }) public columns: DataTableColumnContainer = {};

  @property({ type: Array }) public data: DataTableRowData[] = [];

  @property({ type: Boolean }) public loading = false;

  @property({ type: Boolean }) public selectable = false;

  @property({ type: Boolean }) public clickable = false;

  /**
   * Add an extra row at the bottom of the data table
   * @type {TemplateResult}
   */
  @property({ attribute: false }) public appendRow?;

  @property({ type: Boolean, attribute: "auto-height" })
  public autoHeight = false;

  /**
   * Rows grow to fit their content instead of keeping one height.
   * Has no effect with `autoHeight`, which sizes the table from a fixed row height.
   */
  @property({ type: Boolean, attribute: "flexible-row-height", reflect: true })
  public flexibleRowHeight = false;

  /**
   * The id of the row a page shows elsewhere, like in a sidebar beside the
   * table. That row is marked as the current one. None by default.
   */
  @property({ attribute: false }) public activeRowId?: string;

  // eslint-disable-next-line lit/no-native-attributes
  @property({ type: String }) public id = "id";

  @property({ attribute: false }) public noDataText?: string;

  /**
   * Error to show below the column headings, with a retry action, when loading the table's data failed.
   * Pass `true` to show the default message.
   */
  @property({ attribute: false }) public loadError?: boolean | string;

  @property({ attribute: false }) public searchLabel?: string;

  @property({ type: String }) public filter = "";

  @property({ attribute: false }) public groupColumn?: string;

  @property({ attribute: false }) public groupOrder?: string[];

  @property({ attribute: false })
  public renderGroupActions?: DataTableGroupActions;

  @property({ attribute: false }) public sortColumn?: string;

  @property({ attribute: false }) public sortDirection: SortingDirection = null;

  @property({ attribute: false }) public initialCollapsedGroups?: string[];

  @property({ attribute: false }) public hiddenColumns?: string[];

  @property({ attribute: false }) public columnOrder?: string[];

  /**
   * Each column heading gets a handle on its end edge that sets the column's
   * width, by dragging, a menu or the keyboard. Not in narrow mode.
   */
  @property({ type: Boolean, attribute: "resizable-columns" })
  public resizableColumns = false;

  /** Widths someone set, in CSS pixels, by column id. Fires `column-widths-changed`. */
  @property({ attribute: false }) public columnWidths?: DataTableColumnWidths;

  /**
   * When the columns are wider than the table, its edges fade where columns
   * are out of view, and with a mouse or trackpad a scroll button over each
   * end of the heading row scrolls it, in place of the sideways scrollbar.
   * Not in narrow mode.
   */
  @property({ type: Boolean, attribute: "scroll-edges" })
  public scrollEdges = false;

  /**
   * Keeps the columns from the start up to the main one, and the selection
   * checkbox, at the start while the rest scroll past under them. Stops when
   * that would leave too little room to scroll. Not in narrow mode.
   */
  @property({ type: Boolean, attribute: "pin-main-column" })
  public pinMainColumn = false;

  @state() private _filterable = false;

  // The width a column is being dragged to, until the drag ends
  @state() private _liveWidth?: { key: string; width: number };

  // Each column's least width, its whole heading, measured once drawn
  @state() private _headingMins: Record<string, number> = {};

  // Whether the least widths need measuring again, after the columns changed
  private _headingsChanged = true;

  // Whether the handles' values need writing again, after a width changed
  private _widthsChanged = true;

  // The column whose edge the guide through the rows shows
  @state() private _guideKey?: string;

  // The column being dragged and its width when the drag began
  private _dragStart?: { key: string; width: number };

  // The page's direction, for which way the scroll buttons point
  @state() private _rtl = false;

  // Where the rows last scrolled the header row to, sideways
  private _headerSyncLeft?: number;

  // Whether the pinned columns stay at the start, with room left beside them
  @state() private _pinning = false;

  // How wide the pinned columns are together, while they're pinned
  private _pinWidth = 0;

  // Only read when a scroll button is pressed
  @consume({ context: reducedMotionContext, subscribe: true })
  private _reducedMotion = false;

  private _scrollFade = new ScrollFadeController(this);

  @query(".resize-guide") private _guide?: HTMLElement;

  @queryAll(".mdc-data-table__header-cell")
  private _headerCells!: NodeListOf<HTMLElement & { columnId?: string }>;

  @query(".mdc-data-table__table") private _tableElement?: HTMLElement;

  @query(".mdc-data-table__header-cell--checkbox")
  private _headerCheckboxCell?: HTMLElement;

  @query(".scroll-button.scroll-start")
  private _scrollStartButton?: HTMLElement;

  @query(".scroll-button.scroll-end") private _scrollEndButton?: HTMLElement;

  @state() private _filter = "";

  @state() private _filteredData?: DataTableRowData[];

  // Row count of the data that _filteredData was computed from
  @state() private _filteredDataSourceLength = 0;

  @state() private _headerHeight = 0;

  @query("slot[name='header']") private _header!: HTMLSlotElement;

  @query(".mdc-data-table__header-row") private _headerRow?: HTMLDivElement;

  @query("lit-virtualizer")
  private _scroller?: LitVirtualizer<DataTableRowData>;

  @query(".sticky-group-header") private _stickyGroupHeader?: HTMLElement;

  @queryAll(".mdc-data-table__row[role='row']")
  private _rows!: NodeListOf<HTMLElement & { rowId?: unknown }>;

  @query(".sticky-group-header .group-header")
  private _stickyGroupHeaderCell?: HTMLElement;

  @query(".sticky-group-header .group-actions")
  private _stickyGroupActions?: HTMLElement;

  // Group pinned to the top of the scroller while its own header is scrolled out of view
  @state() private _stickyGroup?: string;

  // Position and width of the sticky group header, applied directly on scroll
  // to avoid re-rendering the table on every frame
  private _stickyGroupPosition = { top: 0, width: 0, scrollLeft: 0 };

  private _stickyGroupFrame?: number;

  // Resizing doesn't scroll or render, but changes the width of the sticky
  // group header and whether the columns overflow
  private _resizeObserver = new ResizeObserver(() => {
    this._scheduleStickyGroupUpdate();
    this._updateRowWidth();
    this._measurePins();
    this._updateHandleValues();
    this._positionGuide();
  });

  private _firstVisibleIndex = 0;

  @state() private _collapsedGroups: string[] = [];

  @state() private _lastSelectedRowId: string | null = null;

  private _checkableRowsCount?: number;

  private _checkedRows: string[] = [];

  private _sortColumns: SortableColumnContainer = {};

  private _sortFilterRunning = false;

  private _sortFilterVersion = 0;

  private _sortFilterRequestedVersion = 0;

  private _sortFilterShownVersion = -1;

  private _throttleSortFilter = throttle(() => this._sortFilterData(), 100);

  // @ts-ignore
  @restoreScroll(".scroller") private _savedScrollPos?: number;

  private _debounceSearch = debounce(
    (value: string) => {
      this._filter = value;
    },
    100,
    false
  );

  public clearSelection(): void {
    this._checkedRows = [];
    this._lastSelectedRowId = null;
    this._checkedRowsChanged();
  }

  /**
   * Focus a clickable row's button without scrolling, or the scroller when the
   * row isn't rendered.
   */
  public focusRow(rowId: string): void {
    const row = Array.from(this._rows).find(
      (element) => String(element.rowId) === rowId
    );
    const button = row?.querySelector<HTMLButtonElement>(".row-button");

    if (button) {
      button.focus({ preventScroll: true });
      return;
    }

    this._focusScroller();
  }

  public selectAll(extraFilter?: (row: DataTableRowData) => boolean): void {
    this._checkedRows = (this._filteredData || [])
      .filter(
        (data) =>
          data.selectable !== false && (!extraFilter || extraFilter(data))
      )
      .map((data) => data[this.id]);
    this._lastSelectedRowId = null;
    this._checkedRowsChanged();
  }

  public connectedCallback() {
    super.connectedCallback();
    this._resizeObserver.observe(this);
    // A heading drawn in a fallback font measures narrower
    document.fonts?.addEventListener("loadingdone", this._measureHeadings);
    if (this._filteredData?.length) {
      // Force update of location of rows
      this._filteredData = [...this._filteredData];
    }
  }

  protected firstUpdated() {
    this.updateComplete.then(() => this._calcTableHeight());
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._resizeObserver.disconnect();
    document.fonts?.removeEventListener("loadingdone", this._measureHeadings);
    // The handles drop their drags when taken out, without ending them, so
    // a drag going on ends here unsaved
    this._dragStart = undefined;
    this._liveWidth = undefined;
    this._guideKey = undefined;
    if (this._stickyGroupFrame !== undefined) {
      cancelAnimationFrame(this._stickyGroupFrame);
      this._stickyGroupFrame = undefined;
    }
  }

  protected updated(changedProps: PropertyValues<this>) {
    // The sticky group header may have just been rendered, and the items may
    // have changed (filter, sort, collapse) without the visible range changing
    this._positionStickyGroupHeader();
    this._scheduleStickyGroupUpdate();

    if (!this._headerRow) {
      return;
    }

    // A column hidden or made fixed mid-drag takes its handle away without
    // ending the drag, which ends here unsaved
    if (
      this._dragStart &&
      !this._headerCell(this._dragStart.key)?.querySelector(".resize-handle")
    ) {
      this._dragStart = undefined;
      this._liveWidth = undefined;
      this._guideKey = undefined;
    }

    if (this._resizable && this._headingsChanged) {
      this._headingsChanged = false;
      this._measureHeadings();
    }

    if (this._widthsChanged) {
      this._widthsChanged = false;
      this._updateHandleValues();
    }
    this._updateScrollButtons();
    this._updateRowWidth();
    this._measurePins();
    this._positionGuide();

    const activeElement = deepActiveElement();

    if (
      changedProps.has("selectable") ||
      (!this.autoHeight &&
        activeElement &&
        AUTO_FOCUS_ALLOWED_ACTIVE_TAGS.includes(activeElement.tagName))
    ) {
      this._focusScroller();
    }
  }

  public willUpdate(properties: PropertyValues) {
    super.willUpdate(properties);

    if (!this.hasUpdated) {
      loadVirtualizer();
    }

    if (
      (properties.has("narrow") || properties.has("resizableColumns")) &&
      !this._resizable
    ) {
      this._dragStart = undefined;
      this._liveWidth = undefined;
      this._guideKey = undefined;
    }

    // What the headings are, or which show, sets their least widths
    if (
      properties.has("columns") ||
      properties.has("hiddenColumns") ||
      properties.has("columnOrder") ||
      properties.has("narrow") ||
      properties.has("resizableColumns")
    ) {
      this._headingsChanged = true;
      this._widthsChanged = true;
    }
    // The least widths count once they're drawn, so the handles read their
    // values after the render they cause
    if (
      properties.has("columnWidths") ||
      properties.has("_liveWidth") ||
      properties.has("_headingMins")
    ) {
      this._widthsChanged = true;
    }

    if (properties.has("columns")) {
      this._filterable = Object.values(this.columns).some(
        (column) => column.filterable
      );

      if (!this.sortColumn) {
        for (const columnId in this.columns) {
          if (this.columns[columnId].direction) {
            this.sortDirection = this.columns[columnId].direction!;
            this.sortColumn = columnId;
            this._lastSelectedRowId = null;

            fireEvent(this, "sorting-changed", {
              column: columnId,
              direction: this.sortDirection,
            });

            break;
          }
        }
      }

      const clonedColumns: DataTableColumnContainer = deepClone(this.columns);
      Object.values(clonedColumns).forEach(
        (column: ClonedDataTableColumnData) => {
          delete column.title;
          delete column.template;
          delete column.extraTemplate;
        }
      );

      this._sortColumns = clonedColumns;
    }

    if (properties.has("filter")) {
      if (!this.hasUpdated) {
        // A restored search must apply before the first filter pass, so the
        // unfiltered rows are never shown
        this._filter = this.filter;
      } else {
        this._debounceSearch(this.filter);
      }
      this._lastSelectedRowId = null;
    }

    if (properties.has("data")) {
      // Clean up checked rows that no longer exist or can no longer be selected
      if (this._checkedRows.length) {
        const validIds = new Set(
          this.data
            .filter((row) => row.selectable !== false)
            .map((row) => String(row[this.id]))
        );
        const validCheckedRows = this._checkedRows.filter((id) =>
          validIds.has(id)
        );
        if (validCheckedRows.length !== this._checkedRows.length) {
          this._checkedRows = validCheckedRows;
          this._checkedRowsChanged();
        }
      }

      this._checkableRowsCount = this.data.filter(
        (row) => row.selectable !== false
      ).length;
    }

    if (!this.hasUpdated && this.initialCollapsedGroups) {
      this._collapsedGroups = this.initialCollapsedGroups;
      this._lastSelectedRowId = null;
      fireEvent(this, "collapsed-changed", { value: this._collapsedGroups });
    } else if (properties.has("groupColumn")) {
      this._collapsedGroups = [];
      this._stickyGroup = undefined;
      this._lastSelectedRowId = null;
      fireEvent(this, "collapsed-changed", { value: this._collapsedGroups });
    }

    if (
      properties.has("_filter") ||
      properties.has("sortColumn") ||
      properties.has("sortDirection")
    ) {
      this._sortFilterVersion++;
      this._throttleSortFilter.cancel();
      this._sortFilterData();
    } else if (properties.has("data") || properties.has("columns")) {
      this._sortFilterVersion++;
      this._throttleSortFilter();
    }

    if (
      properties.has("_filter") ||
      properties.has("sortColumn") ||
      properties.has("sortDirection")
    ) {
      this._lastSelectedRowId = null;
    }

    if (
      this._filteredData &&
      (properties.has("selectable") ||
        properties.has("hiddenColumns") ||
        properties.has("activeRowId"))
    ) {
      this._filteredData = [...this._filteredData];
    }
  }

  private _memRenderRow = memoizeOne(
    (
      columns: DataTableColumnContainer,
      narrow: boolean,
      widths?: DataTableColumnWidths,
      mins?: Record<string, number>,
      pinned?: string[]
    ) =>
      (row: DataTableRowData, index: number) =>
        this._renderRow(columns, narrow, widths, mins, pinned, row, index)
  );

  // The widths in effect: those set, and the one being dragged
  private _effectiveWidths = memoizeOne(
    (
      columnWidths: DataTableColumnWidths | undefined,
      live: { key: string; width: number } | undefined
    ): DataTableColumnWidths =>
      live ? { ...columnWidths, [live.key]: live.width } : (columnWidths ?? {})
  );

  private get _resizable() {
    return this.resizableColumns && !this.narrow;
  }

  private get _scrollEdges() {
    return this.scrollEdges && !this.narrow;
  }

  private get _pinMainColumn() {
    return this.pinMainColumn && !this.narrow;
  }

  /**
   * With `pin-main-column`, the keys of the columns that stay at the start:
   * the selection checkbox, then each shown column up to and including the
   * main one. None when the main column isn't shown. The order and hidden
   * columns are only here so the result changes with them.
   */
  private _pinnedKeys = memoizeOne(
    (
      _columnOrder: string[] | undefined,
      _hiddenColumns: string[] | undefined,
      columns: DataTableColumnContainer,
      selectable: boolean,
      enabled: boolean
    ): string[] => {
      if (!enabled) {
        return [];
      }
      const keys = selectable ? [CHECKBOX_PIN_KEY] : [];
      for (const [key, column] of Object.entries(columns)) {
        if (!this._isColumnVisible(key, column)) {
          continue;
        }
        keys.push(key);
        if (column.main) {
          return keys;
        }
      }
      return [];
    }
  );

  private _getPinnedKeys() {
    return this._pinnedKeys(
      this.columnOrder,
      this.hiddenColumns,
      this._sortedColumns(this.columns, this.columnOrder),
      this.selectable,
      this._pinMainColumn
    );
  }

  private _pinClasses(key: string, pinned?: string[]) {
    return { pinned: Boolean(pinned?.includes(key)) };
  }

  // Where a pinned cell stays, as measured by _measurePins
  private _pinStyle(key: string, pinned?: string[]) {
    const index = pinned ? pinned.indexOf(key) : -1;
    return index === -1 ? {} : { "--_pin-offset": `var(--_pin-${index}, 0px)` };
  }

  private _sortedColumns = memoizeOne(
    (columns: DataTableColumnContainer, columnOrder?: string[]) => {
      if (!columnOrder || !columnOrder.length) {
        return columns;
      }

      return Object.keys(columns)
        .sort((a, b) => {
          const orderA = columnOrder!.indexOf(a);
          const orderB = columnOrder!.indexOf(b);
          const fixedA = Boolean(columns[a].lastFixed);
          const fixedB = Boolean(columns[b].lastFixed);
          if (fixedA !== fixedB) {
            return fixedA ? 1 : -1;
          }
          if (orderA !== orderB) {
            if (orderA === -1) {
              return 1;
            }
            if (orderB === -1) {
              return -1;
            }
          }
          return orderA - orderB;
        })
        .reduce((obj, key) => {
          obj[key] = columns[key];
          return obj;
        }, {}) as DataTableColumnContainer;
    }
  );

  protected render() {
    const columns = this._sortedColumns(this.columns, this.columnOrder);

    const widths = this._resizable
      ? this._effectiveWidths(this.columnWidths, this._liveWidth)
      : undefined;
    const mins = this._resizable ? this._headingMins : undefined;
    const pinned = this._getPinnedKeys();

    const renderRow = this._memRenderRow(
      columns,
      this.narrow,
      widths,
      mins,
      pinned
    );

    const filteredDataLength = this._filteredData?.length || 0;

    const showSkeleton =
      !filteredDataLength &&
      Boolean(
        this.loading ||
        !this._filteredData ||
        (this.data.length && !this._filteredDataSourceLength)
      );

    const items = this._filteredData
      ? this._groupData(
          this._filteredData,
          this._i18n?.localize,
          this._i18n?.locale,
          this.appendRow,
          this.groupColumn,
          this.groupOrder,
          this._collapsedGroups,
          this.sortColumn,
          this.sortDirection,
          this.renderGroupActions,
          this.flexibleRowHeight && !this.autoHeight
        )
      : [];

    // The pinned group header is the same row as its group's header
    const stickyGroupIndex =
      this._stickyGroup === undefined
        ? -1
        : items.findIndex(
            (item) => item.append && item.groupHeader === this._stickyGroup
          );

    return html`
      <div class="mdc-data-table">
        <slot name="header" @slotchange=${this._calcTableHeight}>
          ${
            this._filterable
              ? html`
                  <div class="table-header">
                    <ha-input-search
                      appearance="outlined"
                      @input=${this._handleSearchChange}
                      .placeholder=${this.searchLabel}
                    ></ha-input-search>
                  </div>
                `
              : ""
          }
        </slot>
        <div
          class="mdc-data-table__table ${classMap({
            "auto-height": this.autoHeight,
            "flexible-row-height": this.flexibleRowHeight && !this.autoHeight,
            resizing: Boolean(this._dragStart),
            "scroll-edges": this._scrollEdges,
            pinning: this._pinMainColumn && this._pinning,
            "pinned-scrolled":
              this._pinMainColumn && this._pinning && this._scrollFade.start,
            "scroll-fade-start": this._scrollEdges && this._scrollFade.start,
            "scroll-fade-end": this._scrollEdges && this._scrollFade.end,
          })}"
          role="table"
          aria-rowcount=${this._countRows(items) + (this.loadError ? 2 : 1)}
          style=${styleMap({
            height: this.autoHeight
              ? `${(filteredDataLength || 1) * 53 + 53}px`
              : `calc(100% - ${this._headerHeight}px)`,
          })}
        >
          ${
            this._resizable
              ? html`<div class="resize-guide" hidden aria-hidden="true"></div>`
              : nothing
          }
          <div
            class="mdc-data-table__header-row"
            role="row"
            aria-rowindex="1"
            @scroll=${this._scrollContent}
          >
            <slot name="header-row">
              ${
                this.selectable
                  ? html`
                      <div
                        class="mdc-data-table__header-cell mdc-data-table__header-cell--checkbox ${classMap(
                          this._pinClasses(CHECKBOX_PIN_KEY, pinned)
                        )}"
                        style=${styleMap(
                          this._pinStyle(CHECKBOX_PIN_KEY, pinned)
                        )}
                        role="columnheader"
                      >
                        <ha-checkbox
                          class="mdc-data-table__row-checkbox"
                          .accessibleLabel=${
                            this._i18n?.localize?.(
                              "ui.components.data-table.select_all"
                            ) ?? ""
                          }
                          @change=${this._handleHeaderRowCheckboxClick}
                          .indeterminate=${
                            !!this._checkedRows.length &&
                            this._checkedRows.length !==
                              this._checkableRowsCount
                          }
                          .checked=${
                            !!this._checkedRows.length &&
                            this._checkedRows.length ===
                              this._checkableRowsCount
                          }
                        >
                        </ha-checkbox>
                      </div>
                    `
                  : ""
              }
              ${Object.entries(columns).map(([key, column]) => {
                if (!this._isColumnVisible(key, column)) {
                  return nothing;
                }
                const sorted = key === this.sortColumn;
                const resizable =
                  this._resizable && this._isColumnResizable(column);
                const classes = {
                  "mdc-data-table__header-cell--numeric":
                    column.type === "numeric",
                  "mdc-data-table__header-cell--icon": column.type === "icon",
                  "mdc-data-table__header-cell--icon-button":
                    column.type === "icon-button",
                  "mdc-data-table__header-cell--overflow-menu":
                    column.type === "overflow-menu",
                  "mdc-data-table__header-cell--overflow":
                    column.type === "overflow",
                  "mdc-data-table__header-cell--resizable": resizable,
                  ...this._pinClasses(key, pinned),
                  sortable: Boolean(column.sortable),
                  "not-sorted": Boolean(column.sortable && !sorted),
                };
                return html`
                  <div
                    aria-label=${ifDefined(column.label)}
                    class="mdc-data-table__header-cell ${classMap(classes)}"
                    style=${styleMap(
                      this._cellStyles(column, key, widths, mins, pinned)
                    )}
                    role="columnheader"
                    aria-sort=${ifDefined(
                      sorted
                        ? this.sortDirection === "desc"
                          ? "descending"
                          : "ascending"
                        : undefined
                    )}
                    @click=${this._handleHeaderClick}
                    .columnId=${key}
                    title=${ifDefined(column.title)}
                  >
                    ${
                      column.sortable
                        ? html`<button type="button" class="sort-button">
                            <ha-svg-icon
                              .path=${
                                sorted && this.sortDirection === "desc"
                                  ? mdiArrowDown
                                  : mdiArrowUp
                              }
                            ></ha-svg-icon>
                            <span class="heading-text">${column.title}</span>
                          </button>`
                        : html`<span class="heading-text"
                            >${column.title}</span
                          >`
                    }
                    ${
                      resizable
                        ? this._renderResizeHandle(key, column)
                        : nothing
                    }
                  </div>
                `;
              })}
            </slot>
          </div>
          ${
            this.loadError
              ? html`<div class="load-error" role="row" aria-rowindex="2">
                  <div role="cell">
                    <ha-alert alert-type="error">
                      ${
                        typeof this.loadError === "string"
                          ? this.loadError
                          : this._i18n?.localize?.(
                              "ui.components.data-table.load_error"
                            ) || "Failed to load data"
                      }
                      <ha-button
                        slot="action"
                        appearance="plain"
                        .loading=${this.loading}
                        @click=${this._retryLoad}
                      >
                        ${
                          this._i18n?.localize?.(
                            "ui.components.data-table.retry"
                          ) || "Retry"
                        }
                      </ha-button>
                    </ha-alert>
                  </div>
                </div>`
              : nothing
          }
          ${
            // Only what takes the skeleton rows' place fades in, not rows
            // that come back after a filter matched nothing
            skeletonOr(
              showSkeleton,
              // Only built while it shows, so loaded tables skip the work
              !showSkeleton
                ? nothing
                : html`
                    <div class="mdc-data-table__content" role="row">
                      <ha-fade-in .duration=${300} easing="ease-in">
                        <div role="cell">
                          <div
                            role="progressbar"
                            aria-label=${
                              this._i18n?.localize?.("ui.common.loading") ||
                              "Loading"
                            }
                          >
                            ${Array.from(
                              {
                                length: this.autoHeight
                                  ? 1
                                  : Math.ceil(window.innerHeight / ROW_HEIGHT),
                              },
                              () => html`
                                <div class="mdc-data-table__row">
                                  ${
                                    this.selectable
                                      ? html`<div
                                          class="mdc-data-table__cell mdc-data-table__cell--checkbox"
                                        ></div>`
                                      : nothing
                                  }
                                  ${Object.entries(columns).map(
                                    ([key, column]) =>
                                      (this.narrow &&
                                        !column.main &&
                                        !column.showNarrow) ||
                                      !this._isColumnVisible(key, column)
                                        ? nothing
                                        : html`
                                            <div
                                              class="mdc-data-table__cell ${classMap(
                                                this._cellClasses(column)
                                              )}"
                                              style=${styleMap(
                                                this._cellStyles(
                                                  column,
                                                  key,
                                                  widths,
                                                  mins
                                                )
                                              )}
                                            >
                                              ${
                                                column.type === "icon"
                                                  ? html`<ha-skeleton-icon></ha-skeleton-icon>`
                                                  : column.type ===
                                                        "icon-button" ||
                                                      column.type ===
                                                        "overflow-menu"
                                                    ? nothing
                                                    : html`<ha-skeleton-text></ha-skeleton-text>`
                                              }
                                            </div>
                                          `
                                  )}
                                </div>
                              `
                            )}
                          </div>
                        </div>
                      </ha-fade-in>
                    </div>
                  `,
              () =>
                !this._filteredData?.length
                  ? this.loadError
                    ? nothing
                    : html`
                        <div class="mdc-data-table__content">
                          <div class="mdc-data-table__row" role="row">
                            <div
                              class="mdc-data-table__cell grows center"
                              role="cell"
                            >
                              ${
                                this.data.length
                                  ? this._i18n?.localize?.(
                                      "ui.components.data-table.no_match_filter"
                                    ) || "No rows matching current filters"
                                  : this.noDataText ||
                                    this._i18n?.localize?.(
                                      "ui.components.data-table.no-data"
                                    ) ||
                                    "No data"
                              }
                            </div>
                          </div>
                        </div>
                      `
                  : html`
                      ${
                        this.groupColumn &&
                        !this.autoHeight &&
                        this._stickyGroup !== undefined
                          ? html`<div
                              class="mdc-data-table__row sticky-group-header"
                              role="row"
                              aria-rowindex=${ifDefined(
                                stickyGroupIndex === -1
                                  ? undefined
                                  : stickyGroupIndex + (this.loadError ? 3 : 2)
                              )}
                              .group=${this._stickyGroup}
                              @click=${this._collapseStickyGroup}
                            >
                              ${keyed(
                                this._stickyGroup,
                                this._renderGroupHeader(
                                  this._stickyGroup,
                                  items[stickyGroupIndex]?.groupRows ?? [],
                                  this._collapsedGroups.includes(
                                    this._stickyGroup
                                  ),
                                  this._i18n?.localize,
                                  this.renderGroupActions,
                                  true
                                )
                              )}
                            </div>`
                          : nothing
                      }
                      <!-- The list fades in as a whole; rows made later as it
                    scrolls show at once -->
                      <lit-virtualizer
                        scroller
                        class="mdc-data-table__content scroller ha-scrollbar ${classMap(
                          {
                            grouped:
                              Boolean(this.groupColumn) && !this.autoHeight,
                          }
                        )}"
                        tabindex=${ifDefined(!this.autoHeight ? "0" : undefined)}
                        @scroll=${this._saveScrollPos}
                        @visibilityChanged=${this._handleVisibilityChanged}
                        .items=${items}
                        .keyFunction=${this._keyFunction}
                        .layout=${this._virtualizerLayout}
                        .renderItem=${renderRow}
                        ${
                          this._scrollEdges || this._pinMainColumn
                            ? this._scrollFade.target()
                            : nothing
                        }
                      ></lit-virtualizer>
                    `
            )
          }
        </div>
        ${
          // Outside the table, whose fades would fade them too
          this._scrollEdges
            ? html`<ha-icon-button
                  class="scroll-button scroll-start ${classMap({
                    shown: this._scrollFade.start,
                  })}"
                  .path=${this._rtl ? mdiChevronRight : mdiChevronLeft}
                  .label=${
                    this._i18n?.localize?.(
                      this._rtl
                        ? "ui.components.data-table.scroll_right"
                        : "ui.components.data-table.scroll_left"
                    ) || (this._rtl ? "Scroll right" : "Scroll left")
                  }
                  @click=${this._scrollToStart}
                ></ha-icon-button>
                <ha-icon-button
                  class="scroll-button scroll-end ${classMap({
                    shown: this._scrollFade.end,
                  })}"
                  .path=${this._rtl ? mdiChevronLeft : mdiChevronRight}
                  .label=${
                    this._i18n?.localize?.(
                      this._rtl
                        ? "ui.components.data-table.scroll_left"
                        : "ui.components.data-table.scroll_right"
                    ) || (this._rtl ? "Scroll left" : "Scroll right")
                  }
                  @click=${this._scrollToEnd}
                ></ha-icon-button>`
            : nothing
        }
      </div>
    `;
  }

  private _resizeMenuItems = memoizeOne(
    (localize: LocalizeFunc | undefined): HaResizeMenuItem[] => [
      {
        action: "wider",
        label: localize?.("ui.components.data-table.resize.wider") || "Wider",
        iconPath: mdiArrowExpandHorizontal,
        keepOpen: true,
      },
      {
        action: "narrower",
        label:
          localize?.("ui.components.data-table.resize.narrower") || "Narrower",
        iconPath: mdiArrowCollapseHorizontal,
        keepOpen: true,
      },
      {
        action: "fit",
        label:
          localize?.("ui.components.data-table.resize.fit") || "Fit to content",
        iconPath: mdiTableColumnWidth,
      },
      "divider",
      {
        action: "reset",
        label:
          localize?.("ui.components.data-table.resize.reset") || "Reset width",
        iconPath: mdiRestore,
      },
      {
        action: "reset_all",
        label:
          localize?.("ui.components.data-table.resize.reset_all") ||
          "Reset all widths",
        iconPath: mdiTableRefresh,
      },
    ]
  );

  // Its width and widest width are written by _updateHandleValues
  private _renderResizeHandle(key: string, column: DataTableColumnData) {
    const title =
      typeof column.title === "string" && column.title
        ? column.title
        : typeof column.label === "string"
          ? column.label
          : undefined;

    // Its appearance is set in the template, not left to the handle's
    // default, so its width applies before it first renders and the
    // headings' least widths can measure it
    return html`<ha-resize-handle
      class="resize-handle"
      appearance="subtle"
      .columnId=${key}
      .label=${
        title
          ? this._i18n?.localize?.("ui.components.data-table.resize.column", {
              name: title,
            }) || `Resize ${title} column`
          : this._i18n?.localize?.(
              "ui.components.data-table.resize.column_generic"
            ) || "Resize column"
      }
      .valueMin=${this._headingMins[key]}
      .menuItems=${this._resizeMenuItems(this._i18n?.localize)}
      double-click-action="fit"
      @resize-start=${this._handleResizeStart}
      @resize-move=${this._handleResizeMove}
      @resize-end=${this._handleResizeEnd}
      @resize-step=${this._handleResizeStep}
      @resize-jump=${this._handleResizeJump}
      @resize-action=${this._handleResizeAction}
      @resize-cancel=${this._hideGuide}
      @focusout=${this._hideGuide}
    ></ha-resize-handle>`;
  }

  // Group headers are keyed by their group, so they keep their actions' state
  // when the data changes. The prefixes keep them apart from row ids.
  private _keyFunction = (row: DataTableRowData) =>
    row?.[this.id]
      ? `row-${row[this.id]}`
      : row?.groupHeader !== undefined
        ? `group-${row.groupHeader}`
        : row;

  private _virtualizerLayout = {
    type: DataTableFlowLayout,
    keyFunction: this._keyFunction,
  };

  private _renderMainValue(value: unknown) {
    return this.clickable
      ? html`<button
          type="button"
          class="row-button"
          @mouseover=${this._setTitle}
          @focus=${this._setTitle}
        >
          ${value}
        </button>`
      : value;
  }

  private _countRows = memoizeOne(
    (items: DataTableRowData[]) =>
      items.filter(
        (item) =>
          !item.empty && (!item.append || item.groupHeader !== undefined)
      ).length
  );

  private _renderRow = (
    columns: DataTableColumnContainer,
    narrow: boolean,
    widths: DataTableColumnWidths | undefined,
    mins: Record<string, number> | undefined,
    pinned: string[] | undefined,
    row: DataTableRowData,
    index: number
  ) => {
    // not sure how this happens...
    if (!row) {
      return nothing;
    }
    if (row.append) {
      const isGroupHeader = row.groupHeader !== undefined;
      return html`<div
        role=${ifDefined(isGroupHeader ? "row" : undefined)}
        aria-rowindex=${ifDefined(
          isGroupHeader ? index + (this.loadError ? 3 : 2) : undefined
        )}
        class="mdc-data-table__row ${classMap({
          "group-header-row": isGroupHeader,
        })}"
        .group=${row.groupHeader}
      >
        ${row.content}
      </div>`;
    }
    if (row.empty) {
      return html`<div class="mdc-data-table__row empty-row"></div>`;
    }
    const active =
      this.activeRowId !== undefined &&
      String(row[this.id]) === this.activeRowId;
    return html`
      <div
        aria-rowindex=${index + (this.loadError ? 3 : 2)}
        role="row"
        .rowId=${row[this.id]}
        @click=${this._handleRowClick}
        class="mdc-data-table__row ${classMap({
          "mdc-data-table__row--selected": this._checkedRows.includes(
            String(row[this.id])
          ),
          "mdc-data-table__row--active": active,
          clickable: this.clickable,
        })}"
        aria-selected=${ifDefined(
          this._checkedRows.includes(String(row[this.id])) ? true : undefined
        )}
        aria-current=${ifDefined(active ? "true" : undefined)}
        .selectable=${row.selectable !== false}
      >
        ${
          this.selectable
            ? html`
                <div
                  class="mdc-data-table__cell mdc-data-table__cell--checkbox ${classMap(
                    this._pinClasses(CHECKBOX_PIN_KEY, pinned)
                  )}"
                  style=${styleMap(this._pinStyle(CHECKBOX_PIN_KEY, pinned))}
                  role="cell"
                >
                  <ha-checkbox
                    class="mdc-data-table__row-checkbox"
                    .accessibleLabel=${this._rowCheckboxLabel(columns, row)}
                    @click=${this._handleRowCheckboxClicked}
                    .rowId=${row[this.id]}
                    .disabled=${row.selectable === false}
                    .checked=${this._checkedRows.includes(String(row[this.id]))}
                  >
                  </ha-checkbox>
                </div>
              `
            : ""
        }
        ${Object.entries(columns).map(([key, column]) => {
          if (
            (narrow && !column.main && !column.showNarrow) ||
            !this._isColumnVisible(key, column)
          ) {
            return nothing;
          }
          return html`
            <div
              @mouseover=${this._setTitle}
              @focus=${this._setTitle}
              role=${column.main ? "rowheader" : "cell"}
              class="mdc-data-table__cell ${classMap({
                ...this._cellClasses(column),
                ...this._pinClasses(key, pinned),
              })}"
              style=${styleMap(
                this._cellStyles(column, key, widths, mins, pinned)
              )}
            >
              ${
                column.template
                  ? column.main
                    ? this._renderMainValue(column.template(row))
                    : column.template(row)
                  : narrow && column.main
                    ? html`<div class="primary">
                          ${this._renderMainValue(row[key])}
                        </div>
                        <div class="secondary">
                          ${join(
                            Object.entries(columns)
                              .filter(([key2, column2]) =>
                                this._isSecondaryColumnVisible(key2, column2)
                              )
                              .map(([key2, column2]) =>
                                column2.template
                                  ? column2.template(row)
                                  : row[key2]
                              )
                              .filter(this._hasCellValue),
                            STRINGS_SEPARATOR_DOT
                          )}
                        </div>
                        ${
                          column.extraTemplate
                            ? column.extraTemplate(row)
                            : nothing
                        }`
                    : html`${
                        column.main ? this._renderMainValue(row[key]) : row[key]
                      }${
                        column.extraTemplate
                          ? column.extraTemplate(row)
                          : nothing
                      }`
              }
            </div>
          `;
        })}
      </div>
    `;
  };

  private _rowCheckboxLabel(
    columns: DataTableColumnContainer,
    row: DataTableRowData
  ): string {
    const mainKey = Object.keys(columns).find((key) => columns[key].main);
    const name = mainKey ? row[mainKey] : undefined;
    return (
      (typeof name === "string" && name
        ? this._i18n?.localize?.("ui.components.data-table.select_row", {
            name,
          })
        : this._i18n?.localize?.(
            "ui.components.data-table.select_row_generic"
          )) ?? ""
    );
  }

  private _isColumnVisible(key: string, column: DataTableColumnData): boolean {
    if (column.hidden) {
      return false;
    }
    if (!this.columnOrder?.includes(key)) {
      return !column.defaultHidden;
    }
    return !(this.hiddenColumns?.includes(key) ?? column.defaultHidden);
  }

  private _isSecondaryColumnVisible(
    key: string,
    column: DataTableColumnData
  ): boolean {
    // The grouped value is already shown in the sticky group header, which
    // isn't available for auto-height tables
    if (
      column.main ||
      column.showNarrow ||
      (!this.autoHeight && key === this.groupColumn)
    ) {
      return false;
    }
    return this._isColumnVisible(key, column);
  }

  private _hasCellValue = (value: unknown): boolean =>
    value !== undefined && value !== null && value !== "" && value !== nothing;

  private _cellClasses = (column: DataTableColumnData) => ({
    "mdc-data-table__cell--flex": column.type === "flex",
    "mdc-data-table__cell--numeric": column.type === "numeric",
    "mdc-data-table__cell--icon": column.type === "icon",
    "mdc-data-table__cell--icon-button": column.type === "icon-button",
    "mdc-data-table__cell--overflow-menu": column.type === "overflow-menu",
    "mdc-data-table__cell--overflow": column.type === "overflow",
    "mdc-data-table__cell--wrap": Boolean(column.wrap),
    "mdc-data-table__cell--resizable":
      this._resizable && this._isColumnResizable(column),
    forceLTR: Boolean(column.forceLTR),
  });

  private _isColumnResizable(column: DataTableColumnData) {
    return (
      column.resizable !== false && !FIXED_WIDTH_TYPES.includes(column.type)
    );
  }

  private _cellStyles = (
    column: DataTableColumnData,
    key: string,
    widths?: DataTableColumnWidths,
    mins?: Record<string, number>,
    pinned?: string[]
  ) => {
    const resizable = widths !== undefined && this._isColumnResizable(column);
    const least = resizable ? mins?.[key] : undefined;
    const set = resizable ? widths[key] : undefined;
    const pin = this._pinStyle(key, pinned);

    // A width someone set is the column's only width, never under its heading
    if (set !== undefined) {
      const width = `${Math.max(set, least ?? 0)}px`;
      return { minWidth: width, maxWidth: width, flex: `0 0 ${width}`, ...pin };
    }

    return {
      ...pin,
      minWidth:
        least === undefined
          ? column.minWidth
          : this._atLeast(column.minWidth, least),
      maxWidth: column.maxWidth,
      flex: column.flex || 1,
    };
  };

  // A column's least width, or its heading's when that's wider. Cells are at
  // least 150px wide unless the column sets its own
  private _atLeast(minWidth: string | undefined, least: number) {
    if (minWidth === undefined) {
      return `${Math.max(150, least)}px`;
    }
    if (/^\d+(\.\d+)?px$/.test(minWidth)) {
      return `${Math.max(parseFloat(minWidth), least)}px`;
    }
    // Browsers without CSS max() drop it, and the column keeps the cells'
    // least width
    return `max(${minWidth}, ${least}px)`;
  }

  private async _sortFilterData() {
    let version = this._sortFilterVersion;
    this._sortFilterRequestedVersion = version;
    if (this._sortFilterRunning || version === this._sortFilterShownVersion) {
      return;
    }
    this._sortFilterRunning = true;
    try {
      const sourceData = this.data;
      const columns = this._sortColumns;
      const filter = this._filter;
      const filteredData = filter
        ? await this._memFilterData(sourceData, columns, filter.trim())
        : sourceData;
      if (this._filter !== filter) {
        return;
      }
      // Only the sorting can have changed, and this run still picks that up
      if (this.data === sourceData && this._sortColumns === columns) {
        version = this._sortFilterVersion;
      }
      const sortedData =
        this.sortColumn && this._sortColumns[this.sortColumn]
          ? await sortData(
              filteredData,
              this._sortColumns[this.sortColumn],
              this.sortDirection,
              this.sortColumn,
              this._i18n?.locale?.language
            )
          : filteredData;
      if (this._filter !== filter) {
        return;
      }
      this._filteredData = sortedData;
      this._filteredDataSourceLength = sourceData.length;
      this._sortFilterShownVersion = version;
    } catch (err) {
      this._memFilterData.clear();
      throw err;
    } finally {
      this._sortFilterRunning = false;
      if (this._sortFilterRequestedVersion !== version) {
        this._sortFilterData();
      }
    }
  }

  private _groupData = memoizeOne(
    (
      data: DataTableRowData[],
      localize: LocalizeFunc | undefined,
      locale: FrontendLocaleData | undefined,
      appendRow,
      groupColumn: string | undefined,
      groupOrder: string[] | undefined,
      collapsedGroups: string[],
      sortColumn: string | undefined,
      sortDirection: SortingDirection,
      renderGroupActions: DataTableGroupActions | undefined,
      flexibleRowHeight: boolean
    ) => {
      if (appendRow || groupColumn) {
        let items = [...data];

        if (groupColumn) {
          const isGroupSortColumn = sortColumn === groupColumn;

          const grouped = groupBy(items, (item) =>
            dataTableGroupKey(item[groupColumn])
          );
          const sortedEntries: [string, DataTableRowData[]][] = Object.keys(
            grouped
          )
            .sort((a, b) => {
              if (!groupOrder && isGroupSortColumn) {
                const comparison = stringCompare(a, b, locale?.language);
                if (sortDirection === "asc") {
                  return comparison;
                }
                return comparison * -1;
              }

              const orderA = groupOrder?.indexOf(a) ?? -1;
              const orderB = groupOrder?.indexOf(b) ?? -1;
              if (orderA !== orderB) {
                if (orderA === -1) {
                  return 1;
                }
                if (orderB === -1) {
                  return -1;
                }
                return orderA - orderB;
              }
              return stringCompare(
                ["", "-", "—"].includes(a) ? "zzz" : a,
                ["", "-", "—"].includes(b) ? "zzz" : b,
                locale?.language
              );
            })
            .reduce(
              (entries, key) => {
                const entry: [string, DataTableRowData[]] = [key, grouped[key]];

                entries.push(entry);
                return entries;
              },
              [] as [string, DataTableRowData[]][]
            );

          const groupedItems: DataTableRowData[] = [];
          sortedEntries.forEach(([groupName, rows]) => {
            groupedItems.push({
              append: true,
              selectable: false,
              groupHeader: groupName,
              groupRows: rows,
              content: this._renderGroupHeader(
                groupName,
                rows,
                collapsedGroups.includes(groupName),
                localize,
                renderGroupActions
              ),
            });
            if (!collapsedGroups.includes(groupName)) {
              groupedItems.push(...rows);
            }
          });
          items = groupedItems;
        }

        if (appendRow) {
          items.push({ append: true, selectable: false, content: appendRow });
        }

        if (!flexibleRowHeight) {
          items.push({ empty: true });
        }

        return items;
      }
      return flexibleRowHeight ? data : [...data, { empty: true }];
    }
  );

  private _renderGroupHeader(
    groupName: string,
    rows: DataTableRowData[],
    collapsed: boolean,
    localize: LocalizeFunc | undefined,
    renderGroupActions: DataTableGroupActions | undefined,
    sticky = false
  ) {
    // The sticky copy's button and name are hidden from assistive technology,
    // and its button is made inert. It handles clicks on its whole row
    // instead, as its cell shifts with horizontal scrolling. The group's
    // actions show in the sticky copy while it is pinned, so they stay
    // available there.
    return html`<div
      class="mdc-data-table__cell group-header"
      role="cell"
      .group=${groupName}
      @click=${sticky ? nothing : this._collapseGroup}
    >
      <ha-icon-button
        .path=${mdiChevronUp}
        .label=${
          localize?.(
            `ui.components.data-table.${collapsed ? "expand" : "collapse"}`
          ) || (collapsed ? "Expand" : "Collapse")
        }
        class=${collapsed ? "collapsed" : ""}
        ?inert=${sticky}
      >
      </ha-icon-button>
      <span
        class="group-name"
        aria-hidden=${ifDefined(sticky ? "true" : undefined)}
      >
        ${
          groupName === UNDEFINED_GROUP_KEY
            ? localize?.("ui.components.data-table.ungrouped") || "Ungrouped"
            : groupName || ""
        }
      </span>
      <div class="group-actions" @click=${this._stopGroupToggle}>
        ${renderGroupActions?.(groupName, rows)}
      </div>
    </div>`;
  }

  // Actions don't toggle the group their header belongs to
  private _stopGroupToggle(ev: Event) {
    ev.stopPropagation();
  }

  private _memFilterData = memoizeOne(
    (
      data: DataTableRowData[],
      columns: SortableColumnContainer,
      filter: string
    ): Promise<DataTableRowData[]> => filterData(data, columns, filter)
  );

  private _handleHeaderClick(
    ev: HASSDomCurrentTargetEvent<HTMLElement & { columnId: string }> &
      MouseEvent
  ) {
    const columnId = ev.currentTarget.columnId;
    // A press on a resize handle resizes rather than sorting
    if (
      !this.columns[columnId].sortable ||
      (ev.target instanceof HTMLElement && ev.target.closest(".resize-handle"))
    ) {
      return;
    }
    if (!this.sortDirection || this.sortColumn !== columnId) {
      this.sortDirection = "asc";
    } else if (this.sortDirection === "asc") {
      this.sortDirection = "desc";
    } else {
      this.sortDirection = "asc";
    }

    this.sortColumn = columnId;

    fireEvent(this, "sorting-changed", {
      column: columnId,
      direction: this.sortDirection,
    });

    // A keyboard click has no detail, keep focus on the sort button then
    if (ev.detail !== 0) {
      this._focusScroller();
    }
  }

  private _handleHeaderRowCheckboxClick(ev: HASSDomTargetEvent<HaCheckbox>) {
    if (ev.target.checked) {
      this.selectAll();
    } else {
      this._checkedRows = [];
      this._checkedRowsChanged();
    }
    this._lastSelectedRowId = null;
  }

  private _handleRowCheckboxClicked = (ev: MouseEvent) => {
    // ha-checkbox label dispatches synthetic click on input, so handle the input click only
    if (!(ev.composedPath()[0] instanceof HTMLInputElement) && !ev.shiftKey) {
      return;
    }

    // In range select mode, use label click for Firefox since it doesn't fire input click events
    if (ev.composedPath()[0] instanceof HTMLInputElement && ev.shiftKey) {
      ev.preventDefault();
    }

    const checkboxElement = ev.currentTarget as HaCheckbox & { rowId: string };

    const rowId = checkboxElement.rowId;

    const groupedData = this._groupData(
      this._filteredData || [],
      this._i18n?.localize,
      this._i18n?.locale,
      this.appendRow,
      this.groupColumn,
      this.groupOrder,
      this._collapsedGroups,
      this.sortColumn,
      this.sortDirection,
      this.renderGroupActions,
      this.flexibleRowHeight && !this.autoHeight
    );

    if (
      groupedData.find((data) => data[this.id] === rowId)?.selectable === false
    ) {
      return;
    }

    const rowIndex = groupedData.findIndex((data) => data[this.id] === rowId);

    if (
      ev instanceof MouseEvent &&
      ev.shiftKey &&
      this._lastSelectedRowId !== null
    ) {
      const lastSelectedRowIndex = groupedData.findIndex(
        (data) => data[this.id] === this._lastSelectedRowId
      );

      if (lastSelectedRowIndex > -1 && rowIndex > -1) {
        this._checkedRows = [
          ...this._checkedRows,
          ...this._selectRange(groupedData, lastSelectedRowIndex, rowIndex),
        ];
      }
    } else if (checkboxElement.checked) {
      if (!this._checkedRows.includes(rowId)) {
        this._checkedRows = [...this._checkedRows, rowId];
      }
    } else {
      this._checkedRows = this._checkedRows.filter((row) => row !== rowId);
    }

    if (rowIndex > -1) {
      this._lastSelectedRowId = rowId;
    }
    this._checkedRowsChanged();
  };

  private _selectRange(
    groupedData: DataTableRowData[],
    startIndex: number,
    endIndex: number
  ) {
    const start = Math.min(startIndex, endIndex);
    const end = Math.max(startIndex, endIndex);

    const checkedRows: string[] = [];

    for (let i = start; i <= end; i++) {
      const row = groupedData[i];
      if (
        row &&
        row.selectable !== false &&
        !this._checkedRows.includes(row[this.id])
      ) {
        checkedRows.push(row[this.id]);
      }
    }

    return checkedRows;
  }

  private _handleRowClick = (
    ev: HASSDomCurrentTargetEvent<HTMLElement & { rowId: string }>
  ) => {
    if (
      ev
        .composedPath()
        .find((el) =>
          [
            "ha-checkbox",
            "ha-button",
            "ha-button",
            "ha-icon-button",
            "ha-assist-chip",
          ].includes((el as HTMLElement).localName)
        )
    ) {
      return;
    }
    const rowId = ev.currentTarget.rowId;
    fireEvent(this, "row-click", { id: rowId }, { bubbles: false });
  };

  private _setTitle(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    if (ev.currentTarget.scrollWidth > ev.currentTarget.offsetWidth) {
      ev.currentTarget.setAttribute("title", ev.currentTarget.innerText);
    }
  }

  private _checkedRowsChanged() {
    // force scroller to update, change it's items
    if (this._filteredData?.length) {
      this._filteredData = [...this._filteredData];
    }
    fireEvent(this, "selection-changed", {
      value: this._checkedRows,
    });
  }

  private _handleSearchChange(ev: InputEvent): void {
    if (this.filter) {
      return;
    }
    this._lastSelectedRowId = null;
    this._debounceSearch((ev.target as HTMLInputElement).value);
  }

  private _focusScroller(): void {
    this._scroller?.focus({
      preventScroll: true,
    });
  }

  private _retryLoad() {
    fireEvent(this, "retry-load");
  }

  // Rows match the header row's width when its columns overflow, so they
  // scroll sideways with it, and fill the table otherwise
  private _updateRowWidth() {
    if (!this._headerRow) {
      return;
    }
    if (this._headerRow.scrollWidth > this._headerRow.clientWidth) {
      this.style.setProperty(
        "--table-row-width",
        `${this._headerRow.scrollWidth}px`
      );
    } else {
      this.style.removeProperty("--table-row-width");
    }
    // The rows the fades measure are recycled as they scroll, so they don't
    // tell it when the columns change width. The fades leave out the rows'
    // scrollbar where it takes room, and the scroll buttons sit over the
    // header row, wherever the table starts
    if (this._scrollEdges) {
      const scrollbar = this._scroller
        ? this._scroller.offsetWidth - this._scroller.clientWidth
        : 0;
      this.style.setProperty("--_scrollbar-size", `${scrollbar}px`);
      this.style.setProperty(
        "--_table-top",
        `${this._tableElement?.offsetTop ?? 0}px`
      );
    }
    if (this._scrollEdges || this._pinMainColumn) {
      this._scrollFade.update();
    }
  }

  private _headerCell(key: string) {
    return Array.from(this._headerCells).find((cell) => cell.columnId === key);
  }

  private _drawnWidth(key: string) {
    return this._headerCell(key)?.getBoundingClientRect().width ?? 0;
  }

  /**
   * Measures each resizable column's least width: its whole heading with the
   * sort arrow's room, the cell's padding and the handle. Runs when the
   * columns change, and when a font loads, as headings change width with the
   * theme's font.
   */
  private _measureHeadings = () => {
    if (!this._resizable) {
      return;
    }
    const mins: Record<string, number> = {};
    this._headerCells.forEach((cell) => {
      const key = cell.columnId;
      const text = cell.querySelector(".heading-text");
      const handle = cell.querySelector(".resize-handle");
      if (key === undefined || !text || !handle) {
        return;
      }
      const style = getComputedStyle(cell);
      // The cell's padding is the same at both ends
      const padding = parseFloat(style.paddingLeft) || 0;
      mins[key] = Math.ceil(
        padding +
          (this.columns[key]?.sortable ? SORT_ARROW_ROOM : 0) +
          textWidth(text) +
          Math.max(padding, handle.getBoundingClientRect().width)
      );
    });
    if (!this._sameSizes(mins, this._headingMins)) {
      this._headingMins = mins;
    }
  };

  /**
   * Gives each resize handle its column's width as drawn, and the widest it
   * can be set to. Written to the handles, as it changes with every width,
   * so the table doesn't render again for it.
   */
  private _updateHandleValues() {
    if (!this._resizable) {
      return;
    }
    const widths = this._effectiveWidths(this.columnWidths, this._liveWidth);
    this._headerCells.forEach((cell) => {
      const key = cell.columnId;
      const handle = cell.querySelector<HaResizeHandle>(".resize-handle");
      if (key === undefined || !handle) {
        return;
      }
      const set = widths[key];
      // A width set under the heading's least width, such as one saved with
      // shorter headings, is drawn at that least width
      const now =
        set === undefined
          ? Math.round(cell.getBoundingClientRect().width)
          : Math.max(set, this._headingMins[key] ?? 0);
      handle.valueNow = now;
      handle.valueMax = Math.max(RESIZE_MAX_WIDTH, now);
    });
  }

  /**
   * Points the scroll buttons the way they scroll on screen, which swaps
   * right to left, and hands focus to the other button when the focused one
   * hides at the end it scrolled to.
   */
  private _updateScrollButtons() {
    if (!this._scrollEdges) {
      return;
    }
    const rtl = getComputedStyle(this).direction === "rtl";
    if (rtl !== this._rtl) {
      this._rtl = rtl;
    }
    const focused = this.shadowRoot?.activeElement;
    if (
      focused === this._scrollStartButton &&
      !this._scrollFade.start &&
      this._scrollFade.end
    ) {
      this._scrollEndButton?.focus();
    } else if (
      focused === this._scrollEndButton &&
      !this._scrollFade.end &&
      this._scrollFade.start
    ) {
      this._scrollStartButton?.focus();
    }
  }

  /**
   * Measures where each pinned column sits from the inline start, written as
   * custom properties, so the rows don't render again for it. Pinning stops
   * while it would leave too little room to scroll the rest.
   */
  private _measurePins() {
    const keys = this._getPinnedKeys();
    if (!keys.length && !this._pinning) {
      return;
    }
    // Everything is read before anything is written, so the layout is worked
    // out once
    const widths = keys.map(
      (key) =>
        (key === CHECKBOX_PIN_KEY
          ? this._headerCheckboxCell
          : this._headerCell(key)
        )?.getBoundingClientRect().width ?? 0
    );
    const row = this._headerRow;
    const view = (this._scroller ?? row)?.clientWidth ?? 0;
    // The rows' inset at the start, such as a safe area, stays clear of the
    // pinned columns
    const rowStyle = row ? getComputedStyle(row) : undefined;
    const inset = rowStyle
      ? parseFloat(
          rowStyle.direction === "rtl"
            ? rowStyle.paddingRight
            : rowStyle.paddingLeft
        ) || 0
      : 0;
    let start = inset;
    widths.forEach((width, index) => {
      this.style.setProperty(`--_pin-${index}`, `${start}px`);
      start += width;
    });
    const pinning = widths.length > 0 && view - start >= PIN_SCROLL_ROOM;
    this._pinWidth = pinning ? start : 0;
    if (pinning) {
      this.style.setProperty("--_pin-width", `${start}px`);
      this.style.setProperty("--_pin-start", `${inset}px`);
    } else {
      this.style.removeProperty("--_pin-width");
      this.style.removeProperty("--_pin-start");
    }
    if (pinning !== this._pinning) {
      this._pinning = pinning;
    }
  }

  // Scrolls the rows, and the heading row with them, by most of the view the
  // pinned columns leave, smoothly unless motion is reduced
  private _scrollByView(toward: "start" | "end") {
    const scroller = this._scroller;
    if (!scroller) {
      return;
    }
    const sign = (toward === "end" ? 1 : -1) * (this._rtl ? -1 : 1);
    scroller.scrollBy({
      left: sign * (scroller.clientWidth - this._pinWidth) * SCROLL_BUTTON_STEP,
      behavior: this._reducedMotion ? "auto" : "smooth",
    });
  }

  private _scrollToStart() {
    this._scrollByView("start");
  }

  private _scrollToEnd() {
    this._scrollByView("end");
  }

  private _sameSizes(a: Record<string, number>, b: Record<string, number>) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => a[key] === b[key])
    );
  }

  // Between the heading's least width and the widest a column can be set
  // to, or its width before the change when that's wider, as a flexible
  // column can be on a wide screen
  private _clampWidth(key: string, width: number, from = 0) {
    return Math.round(
      Math.min(
        Math.max(RESIZE_MAX_WIDTH, from),
        Math.max(this._headingMins[key] ?? 0, width)
      )
    );
  }

  /** Clears every width someone set, and fires `column-widths-changed`. */
  public resetColumnWidths() {
    // A drag going on, such as with another finger, ends without saving
    this._dragStart = undefined;
    this._liveWidth = undefined;
    this._guideKey = undefined;
    this.columnWidths = {};
    fireEvent(this, "column-widths-changed", { value: {} });
  }

  // Sets a column's width, or clears it, and tells the page. `from` is its
  // width before the change
  private _setColumnWidth(key: string, width: number | undefined, from = 0) {
    const columnWidths = { ...this.columnWidths };
    if (width === undefined) {
      delete columnWidths[key];
    } else {
      columnWidths[key] = this._clampWidth(key, width, from);
    }
    this.columnWidths = columnWidths;
    fireEvent(this, "column-widths-changed", { value: columnWidths });
  }

  // The widest drawn value in the column, or its heading. Only the rows
  // drawn are measured, those in view and just past them. Values are
  // measured on one line each, keeping their own line breaks, so a wrapping
  // column fits its longest line, not the width it wraps to now
  private _fitWidth(key: string) {
    const cell = this._headerCell(key);
    const index = cell?.parentElement
      ? Array.from(cell.parentElement.children).indexOf(cell)
      : -1;
    let widest = this._headingMins[key] ?? 0;
    if (index === -1) {
      return widest;
    }
    this._tableElement?.classList.add("measuring-fit");
    this._rows.forEach((row) => {
      // Only data rows: group headers and the no-match message span the table
      if (row.rowId === undefined) {
        return;
      }
      const value = row.children[index];
      if (!(value instanceof HTMLElement)) {
        return;
      }
      const style = getComputedStyle(value);
      widest = Math.max(
        widest,
        textWidth(value) +
          (parseFloat(style.paddingLeft) || 0) +
          (parseFloat(style.paddingRight) || 0)
      );
    });
    this._tableElement?.classList.remove("measuring-fit");
    return Math.ceil(widest);
  }

  // One column drags at a time: another finger on another handle is ignored
  private _handleResizeStart(
    ev: HASSDomCurrentTargetEvent<HaResizeHandle & { columnId: string }>
  ) {
    if (this._dragStart) {
      return;
    }
    const key = ev.currentTarget.columnId;
    this._dragStart = { key, width: this._drawnWidth(key) };
  }

  private _handleResizeMove(
    ev: HASSDomEvent<HASSDomEvents["resize-move"]> &
      HASSDomCurrentTargetEvent<HaResizeHandle & { columnId: string }>
  ) {
    const start = this._dragStart;
    if (!start || start.key !== ev.currentTarget.columnId) {
      return;
    }
    this._liveWidth = {
      key: start.key,
      width: this._clampWidth(
        start.key,
        start.width + ev.detail.inlineDelta,
        start.width
      ),
    };
    this._guideKey = start.key;
  }

  private _handleResizeEnd(
    ev: HASSDomEvent<HASSDomEvents["resize-end"]> &
      HASSDomCurrentTargetEvent<HaResizeHandle & { columnId: string }>
  ) {
    const start = this._dragStart;
    if (!start || start.key !== ev.currentTarget.columnId) {
      return;
    }
    const width = this._liveWidth?.width;
    this._dragStart = undefined;
    this._liveWidth = undefined;
    this._guideKey = undefined;
    if (!ev.detail.cancelled && width !== undefined) {
      this._setColumnWidth(start.key, width, start.width);
    }
  }

  private _handleResizeStep(
    ev: HASSDomEvent<HASSDomEvents["resize-step"]> &
      HASSDomCurrentTargetEvent<HaResizeHandle & { columnId: string }>
  ) {
    const key = ev.currentTarget.columnId;
    const step =
      (ev.detail.large ? RESIZE_BIG_STEP : RESIZE_STEP) *
      ev.detail.inlineDirection;

    const drawn = this._drawnWidth(key);
    this._setColumnWidth(key, drawn + step, drawn);
    this._guideKey = key;
  }

  private _handleResizeJump(
    ev: HASSDomEvent<HASSDomEvents["resize-jump"]> &
      HASSDomCurrentTargetEvent<HaResizeHandle & { columnId: string }>
  ) {
    const key = ev.currentTarget.columnId;
    const from = this._drawnWidth(key);
    const target =
      ev.detail.edge === "start"
        ? (this._headingMins[key] ?? 0)
        : Math.max(RESIZE_MAX_WIDTH, from);

    this._setColumnWidth(key, target, from);
    this._guideKey = key;
  }

  private _handleResizeAction(
    ev: HASSDomEvent<HASSDomEvents["resize-action"]> &
      HASSDomCurrentTargetEvent<HaResizeHandle & { columnId: string }>
  ) {
    const key = ev.currentTarget.columnId;
    const { action } = ev.detail;
    if (action === "wider" || action === "narrower") {
      const step = action === "wider" ? RESIZE_MENU_STEP : -RESIZE_MENU_STEP;
      const drawn = this._drawnWidth(key);
      this._setColumnWidth(key, drawn + step, drawn);
      return;
    }
    if (action === "reset_all") {
      this.resetColumnWidths();
      return;
    }
    if (action === "fit") {
      this._setColumnWidth(key, this._fitWidth(key), this._drawnWidth(key));
      return;
    }
    this._setColumnWidth(key, undefined);
  }

  private _hideGuide() {
    if (!this._dragStart) {
      this._guideKey = undefined;
    }
  }

  // Shows the line through the rows at the column's end edge
  private _positionGuide() {
    const guide = this._guide;
    const table = this._tableElement;
    if (!guide || !table) {
      return;
    }
    const cell =
      this._guideKey === undefined
        ? undefined
        : this._headerCell(this._guideKey);
    if (!cell) {
      guide.hidden = true;
      return;
    }
    const cellRect = cell.getBoundingClientRect();
    const tableRect = table.getBoundingClientRect();
    const edge =
      getComputedStyle(cell).direction === "rtl"
        ? cellRect.left
        : cellRect.right;
    guide.style.left = `${Math.min(tableRect.width, Math.max(0, edge - tableRect.left))}px`;
    guide.hidden = false;
  }

  private async _calcTableHeight() {
    if (this.autoHeight) {
      return;
    }
    await this.updateComplete;
    this._headerHeight = this._header.clientHeight;
  }

  @eventOptions({ passive: true })
  private _saveScrollPos(e: HASSDomTargetEvent<HTMLDivElement>) {
    this._savedScrollPos = e.target.scrollTop;

    if (this._headerRow) {
      this._headerRow.scrollLeft = e.target.scrollLeft;
      // Where the rows asked for, not where the header row stopped: with a
      // scrollbar that takes room the rows scroll further, and the header
      // row's scroll then pulls them back in line with it
      this._headerSyncLeft = e.target.scrollLeft;
    }

    // The guide stays at its column's edge as the columns scroll sideways
    if (this._guideKey !== undefined) {
      this._positionGuide();
    }

    this._scheduleStickyGroupUpdate();
  }

  private _handleVisibilityChanged(ev: VisibilityChangedEvent) {
    this._firstVisibleIndex = ev.first;
    // Fired before the virtualizer positions its children, so measure later
    this._scheduleStickyGroupUpdate();
  }

  private _scheduleStickyGroupUpdate() {
    if (!this.groupColumn) {
      this._stickyGroup = undefined;
      return;
    }
    if (this._stickyGroupFrame !== undefined) {
      return;
    }
    this._stickyGroupFrame = requestAnimationFrame(() => {
      this._stickyGroupFrame = undefined;
      this._updateStickyGroup();
    });
  }

  /**
   * The virtualizer positions rows absolutely, so `position: sticky` can't be
   * used. Instead, an overlay copy of the current group header is shown at the
   * top of the scroller, and the next group header slides under it. The
   * overlay doesn't move with the scroll, as browsers scroll off the main
   * thread and it would lag behind the rows.
   */
  private _updateStickyGroup() {
    const scroller = this._scroller;
    if (
      !scroller ||
      !this.groupColumn ||
      this.autoHeight ||
      scroller.scrollTop <= 0
    ) {
      this._stickyGroup = undefined;
      return;
    }

    const scrollerTop = scroller.getBoundingClientRect().top;
    let group: string | undefined;
    let currentTop = -Infinity;

    scroller
      .querySelectorAll<HTMLElement & { group: string }>(".group-header-row")
      .forEach((row) => {
        const top = row.getBoundingClientRect().top - scrollerTop;
        // Rows can sit at fractional positions, so a header less than a
        // pixel below the top counts as reached
        if (top < 1 && top > currentTop) {
          currentTop = top;
          group = row.group;
        }
      });

    if (group === undefined) {
      // The current group header is not rendered, find it from the first visible row
      const items = scroller.items;
      for (
        let i = Math.min(this._firstVisibleIndex, items.length - 1);
        i >= 0;
        i--
      ) {
        if (items[i]?.append && items[i].groupHeader !== undefined) {
          group = items[i].groupHeader;
          break;
        }
      }
    }

    // A collapsed group has no rows under its header, so there is nothing to
    // keep in context. Let its header scroll naturally instead of pinning a
    // copy of it over the next group's header.
    if (group !== undefined && this._collapsedGroups.includes(group)) {
      group = undefined;
    }

    this._stickyGroup = group;
    this._stickyGroupPosition = {
      top: scroller.offsetTop,
      width: scroller.clientWidth,
      scrollLeft: scroller.scrollLeft,
    };
    this._positionStickyGroupHeader();
  }

  private _positionStickyGroupHeader() {
    const header = this._stickyGroupHeader;
    if (!header) {
      return;
    }
    const { top, width, scrollLeft } = this._stickyGroupPosition;
    header.style.width = `${width}px`;
    header.style.transform = `translateY(${top}px)`;
    // Follow the horizontal scroll of the group header rows it covers
    if (this._stickyGroupHeaderCell) {
      this._stickyGroupHeaderCell.style.transform = `translateX(${-scrollLeft}px)`;
    }

    // Its actions stay at the end of the visible row, like the rows' own
    if (this._stickyGroupActions) {
      this._stickyGroupActions.style.transform = `translateX(${scrollLeft}px)`;
    }
  }

  @eventOptions({ passive: true })
  private _scrollContent(e: HASSDomTargetEvent<HTMLDivElement>) {
    // The heading row scrolling to where the rows put it isn't a scroll to
    // pass back. Setting the rows' position would stop a smooth scroll of
    // theirs, such as a scroll button's or the arrow keys'
    if (
      !this._scroller ||
      (this._headerSyncLeft !== undefined &&
        Math.abs(e.target.scrollLeft - this._headerSyncLeft) < 1)
    ) {
      return;
    }

    this._scroller.scrollLeft = e.target.scrollLeft;
  }

  private _collapseStickyGroup = async (
    ev: HASSDomCurrentTargetEvent<HTMLElement & { group: string }>
  ) => {
    const groupName = ev.currentTarget.group;
    this._collapseGroup(ev);
    await this.updateComplete;
    const scroller = this._scroller;
    if (!scroller) {
      return;
    }
    // Keep the toggled group in view, its rows may have been above the viewport.
    // Scroll a rendered header to the very top ourselves, as scrollIntoView
    // would leave room for the sticky header (scroll-padding-top).
    const row = Array.from(
      scroller.querySelectorAll<HTMLElement & { group: string }>(
        ".group-header-row"
      )
    ).find((headerRow) => headerRow.group === groupName);
    if (row) {
      scroller.scrollTop +=
        row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      return;
    }
    const index = scroller.items.findIndex(
      (item) => item?.append && item.groupHeader === groupName
    );
    if (index !== -1) {
      // The header isn't rendered, but element() still returns a proxy for
      // any index in the items: its scrollIntoView() pins that index in the
      // virtualizer's layout, which renders it and aligns it to the top
      scroller.element(index)?.scrollIntoView({ block: "start" });
    }
  };

  private _collapseGroup = (
    ev: HASSDomCurrentTargetEvent<HTMLElement & { group: string }>
  ) => {
    const groupName = ev.currentTarget.group;
    if (this._collapsedGroups.includes(groupName)) {
      this._collapsedGroups = this._collapsedGroups.filter(
        (grp) => grp !== groupName
      );
    } else {
      this._collapsedGroups = [...this._collapsedGroups, groupName];
    }
    this._lastSelectedRowId = null;
    fireEvent(this, "collapsed-changed", { value: this._collapsedGroups });
  };

  public expandAllGroups() {
    this._collapsedGroups = [];
    this._lastSelectedRowId = null;
    fireEvent(this, "collapsed-changed", { value: this._collapsedGroups });
  }

  public collapseAllGroups() {
    const groupColumn = this.groupColumn;

    if (!groupColumn || !this.data.some((item) => item[groupColumn])) {
      return;
    }

    const grouped = groupBy(this.data, (item) =>
      dataTableGroupKey(item[groupColumn])
    );
    this._collapsedGroups = Object.keys(grouped);
    this._lastSelectedRowId = null;
    fireEvent(this, "collapsed-changed", { value: this._collapsedGroups });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleScrollbar,
      css`
        /* default mdc styles, colors changed, without checkbox styles */
        :host {
          height: 100%;
          --_cell-padding-inline: 16px;
          /* The header row's height, which the fades and the scroll buttons line
             up with */
          --_header-row-height: 56px;
          --_inset-left: var(--data-table-inset-left, 0px);
          --_inset-right: var(--data-table-inset-right, 0px);
        }

        :host([narrow]) {
          --_cell-padding-inline: 8px;
        }
        .mdc-data-table__content {
          font-family: var(--ha-font-family-body);
          -moz-osx-font-smoothing: var(--ha-moz-osx-font-smoothing);
          -webkit-font-smoothing: var(--ha-font-smoothing);
          font-size: 0.875rem;
          line-height: var(--ha-line-height-condensed);
          font-weight: var(--ha-font-weight-normal);
          letter-spacing: 0.0178571429em;
          text-decoration: inherit;
          text-transform: inherit;
        }

        .mdc-data-table {
          background: var(
            --ha-data-table-background,
            var(--data-table-background-color)
          );
          border-radius: var(--ha-border-radius-sm);
          border-width: 1px;
          border-style: solid;
          border-color: var(--divider-color);
          display: inline-flex;
          flex-direction: column;
          box-sizing: border-box;
          overflow: hidden;
        }

        .mdc-data-table__row--selected {
          /* Pinned cells, which hide the row behind them, draw it too */
          --_row-tint: rgba(var(--rgb-primary-color), 0.04);
          background-color: var(--_row-tint);
        }

        /* The same outline as the automation editor's row in its sidebar */
        .mdc-data-table__row--active {
          outline: 2px solid var(--primary-color);
          outline-offset: -2px;
        }

        .mdc-data-table__row {
          display: flex;
          box-sizing: border-box;
          height: var(--data-table-row-height, 52px);
          width: var(--table-row-width, 100%);
        }

        /* The virtualiser measures each row, so rows can differ in height */
        .flexible-row-height .mdc-data-table__row:not(.empty-row) {
          height: auto;
          min-height: var(--data-table-row-height, 52px);
        }

        /* Group headers keep their own height and padding, which their
           actions are centred in */
        .flexible-row-height .mdc-data-table__cell:not(.group-header) {
          align-self: flex-start;
          padding-block: var(--ha-space-3);
        }

        /* Normal, not pre-wrap, so the cell's own template whitespace
           collapses; content that keeps its line breaks sets pre-wrap itself */
        .flexible-row-height .mdc-data-table__cell--wrap,
        .flexible-row-height .mdc-data-table__cell--wrap .primary,
        .flexible-row-height .mdc-data-table__cell--wrap .secondary {
          white-space: normal;
          overflow-wrap: anywhere;
        }

        /* Reserve the bottom inset outside the virtual rows to avoid
           incorrect size estimates with very tall rows. */
        .flexible-row-height .scroller {
          margin-bottom: var(
            --data-table-empty-row-height,
            var(--safe-area-inset-bottom, 0px)
          );
        }

        .mdc-data-table__row.empty-row {
          height: var(
            --data-table-empty-row-height,
            var(--safe-area-inset-bottom, 0px)
          );
        }

        .mdc-data-table__row ~ .mdc-data-table__row {
          border-top: var(--data-table-row-border-width, 1px) solid
            var(--divider-color);
        }

        .mdc-data-table__row.clickable:not(
            .mdc-data-table__row--selected
          ):hover {
          --_row-tint: rgba(var(--rgb-primary-text-color), 0.04);
          background-color: var(--_row-tint);
        }

        .mdc-data-table__header-cell {
          color: var(--primary-text-color);
        }

        .mdc-data-table__cell {
          color: var(--primary-text-color);
        }

        .mdc-data-table__header-row {
          height: var(--_header-row-height);
          flex-shrink: 0;
          display: flex;
          border-bottom: 1px solid var(--divider-color);
          overflow: auto;
        }

        .mdc-data-table {
          width: calc(100% + var(--_inset-left) + var(--_inset-right));
          margin-left: calc(-1 * var(--_inset-left));
          margin-right: calc(-1 * var(--_inset-right));
        }

        /* Hide the scrollbar for Chrome before 121 and Safari before 18.2,
           which don't support scrollbar-width */
        .mdc-data-table__header-row::-webkit-scrollbar {
          display: none;
        }

        .mdc-data-table__header-row {
          scrollbar-width: none;
        }

        .mdc-data-table__cell,
        .mdc-data-table__header-cell {
          padding-inline: var(--_cell-padding-inline);
          min-width: 150px;
          align-self: center;
          overflow: hidden;
          text-overflow: ellipsis;
          flex-shrink: 0;
          box-sizing: border-box;
        }

        .mdc-data-table__cell.mdc-data-table__cell--flex {
          display: flex;
          overflow: initial;
        }

        .mdc-data-table__cell.mdc-data-table__cell--icon {
          overflow: initial;
        }

        .mdc-data-table__header-cell--checkbox,
        .mdc-data-table__cell--checkbox {
          padding-inline-start: var(--_cell-padding-inline);
          padding-inline-end: 0;
          width: 60px;
          min-width: 60px;
        }

        .mdc-data-table__table {
          display: flex;
          flex-direction: column;
          height: 100%;
          width: 100%;
          border: 0;
          white-space: nowrap;
          position: relative;
        }

        .load-error {
          flex-shrink: 0;
          padding: var(--ha-space-2) var(--ha-space-4);
          padding-left: calc(var(--ha-space-4) + var(--_inset-left));
          padding-right: calc(var(--ha-space-4) + var(--_inset-right));
          white-space: normal;
        }

        .load-error ha-alert {
          display: block;
        }

        .mdc-data-table__cell {
          font-family: var(--ha-font-family-body);
          -moz-osx-font-smoothing: var(--ha-moz-osx-font-smoothing);
          -webkit-font-smoothing: var(--ha-font-smoothing);
          font-size: 0.875rem;
          line-height: var(--ha-line-height-condensed);
          font-weight: var(--ha-font-weight-normal);
          letter-spacing: 0.0178571429em;
          text-decoration: inherit;
          text-transform: inherit;
          flex-grow: 0;
          flex-shrink: 0;
        }

        .mdc-data-table__cell a {
          color: inherit;
          text-decoration: none;
        }

        .row-button {
          max-width: 100%;
          padding: 0;
          border: none;
          background: none;
          font: inherit;
          letter-spacing: inherit;
          color: inherit;
          text-align: inherit;
          overflow: hidden;
          text-overflow: ellipsis;
          cursor: pointer;
        }

        .row-button:focus-visible,
        .sort-button:focus-visible {
          outline: var(--ha-border-width-md) solid var(--primary-color);
          outline-offset: calc(-1 * var(--ha-border-width-md));
          border-radius: var(--ha-border-radius-sm);
        }

        @supports selector(:has(*)) {
          .row-button:focus-visible {
            outline: none;
          }

          .mdc-data-table__row:has(.row-button:focus-visible) {
            outline: var(--ha-border-width-md) solid var(--primary-color);
            outline-offset: calc(-1 * var(--ha-border-width-md));
          }
        }

        .sort-button {
          display: block;
          width: calc(100% + 2 * var(--ha-space-2));
          margin-inline: calc(-1 * var(--ha-space-2));
          padding: var(--ha-space-1) var(--ha-space-2);
          border: none;
          background: none;
          font: inherit;
          letter-spacing: inherit;
          color: inherit;
          text-align: inherit;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          cursor: pointer;
        }

        .mdc-data-table__cell--numeric {
          text-align: var(--float-end);
          direction: ltr;
        }

        .mdc-data-table__cell--icon {
          color: var(--secondary-text-color);
          text-align: center;
        }

        .mdc-data-table__header-cell--icon,
        .mdc-data-table__cell--icon {
          min-width: 64px;
          flex: 0 0 64px !important;
        }

        .mdc-data-table__cell--icon img {
          width: 24px;
          height: 24px;
        }

        .mdc-data-table__header-cell.mdc-data-table__header-cell--icon {
          text-align: center;
        }

        .mdc-data-table__header-cell.sortable.mdc-data-table__header-cell--icon:hover,
        .mdc-data-table__header-cell.sortable.mdc-data-table__header-cell--icon:focus-within,
        .mdc-data-table__header-cell.sortable.mdc-data-table__header-cell--icon:not(
            .not-sorted
          ) {
          text-align: var(--float-start);
        }

        .mdc-data-table__cell--icon:first-child img,
        .mdc-data-table__cell--icon:first-child ha-icon,
        .mdc-data-table__cell--icon:first-child ha-svg-icon,
        .mdc-data-table__cell--icon:first-child ha-state-icon,
        .mdc-data-table__cell--icon:first-child ha-domain-icon,
        .mdc-data-table__cell--icon:first-child ha-service-icon,
        .mdc-data-table__cell--icon:first-child ha-skeleton-icon {
          margin-left: 8px;
          margin-inline-start: 8px;
          margin-inline-end: initial;
        }

        .mdc-data-table__cell--icon:first-child state-badge {
          margin-right: -8px;
          margin-inline-end: -8px;
          margin-inline-start: initial;
        }

        .mdc-data-table__cell--overflow-menu,
        .mdc-data-table__header-cell--overflow-menu,
        .mdc-data-table__header-cell--icon-button,
        .mdc-data-table__cell--icon-button {
          min-width: 64px;
          flex: 0 0 64px !important;
          padding: 8px;
        }

        .mdc-data-table__header-cell--icon-button,
        .mdc-data-table__cell--icon-button {
          min-width: 56px;
          width: 56px;
        }

        .mdc-data-table__cell--overflow-menu,
        .mdc-data-table__cell--icon-button {
          color: var(--secondary-text-color);
          text-overflow: clip;
        }

        .mdc-data-table__header-cell--icon-button:first-child,
        .mdc-data-table__cell--icon-button:first-child,
        .mdc-data-table__header-cell--icon-button:last-child,
        .mdc-data-table__cell--icon-button:last-child {
          width: 64px;
        }

        .mdc-data-table__cell--overflow-menu:first-child,
        .mdc-data-table__header-cell--overflow-menu:first-child,
        .mdc-data-table__header-cell--icon-button:first-child,
        .mdc-data-table__cell--icon-button:first-child {
          padding-inline-start: var(--_cell-padding-inline);
          padding-inline-end: initial;
        }

        .mdc-data-table__cell--overflow-menu:last-child,
        .mdc-data-table__header-cell--overflow-menu:last-child,
        .mdc-data-table__header-cell--icon-button:last-child,
        .mdc-data-table__cell--icon-button:last-child {
          padding-inline-end: var(--_cell-padding-inline);
          padding-inline-start: initial;
        }
        .mdc-data-table__cell--overflow-menu,
        .mdc-data-table__cell--overflow,
        .mdc-data-table__header-cell--overflow-menu,
        .mdc-data-table__header-cell--overflow {
          overflow: initial;
        }
        .mdc-data-table__cell--icon-button a {
          color: var(--secondary-text-color);
        }

        .mdc-data-table__header-cell {
          font-family: var(--ha-font-family-body);
          -moz-osx-font-smoothing: var(--ha-moz-osx-font-smoothing);
          -webkit-font-smoothing: var(--ha-font-smoothing);
          font-size: var(--ha-font-size-s);
          line-height: var(--ha-line-height-normal);
          font-weight: var(--ha-font-weight-medium);
          letter-spacing: 0.0071428571em;
          text-decoration: inherit;
          text-transform: inherit;
          text-align: var(--float-start);
        }

        .mdc-data-table__header-cell--numeric {
          text-align: var(--float-end);
        }

        /* custom from here */

        .group-header {
          padding-top: 12px;
          height: var(--data-table-row-height, 52px);
          padding-left: 12px;
          padding-inline-start: 12px;
          padding-inline-end: initial;
          width: 100%;
          font-weight: var(--ha-font-weight-medium);
          display: flex;
          align-items: center;
          cursor: pointer;
          /* Clipping would make the cell the actions' sticky scroll container,
             and cut off the pinned header's actions */
          overflow: visible;
        }

        .group-name {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .group-header ha-icon-button {
          transition: transform 0.2s ease;
        }

        .group-header ha-icon-button.collapsed {
          transform: rotate(180deg);
        }

        .group-actions {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          /* Centre in the row, not below the header's top padding */
          align-self: stretch;
          margin-top: -12px;
          margin-inline-start: auto;
          /* The rows' icon button size, inherited by the actions */
          --_button-size: var(--data-table-group-actions-button-size, 48px);
          --ha-icon-button-size: var(--_button-size);
          --mdc-icon-size: var(--data-table-group-actions-icon-size, 24px);
          /* Centre the last action over the row's last cell, such as an
             overflow menu, which is a 48px icon button */
          padding-inline-end: calc(
            var(--ha-space-4) + (48px - var(--_button-size)) / 2
          );
          /* Stay in view when the rows scroll horizontally */
          position: sticky;
          inset-inline-end: 0;
          cursor: default;
          /* Don't pass the group name's weight on to the actions */
          font-weight: var(--ha-font-weight-normal);
          /* Inherited by the actions, like the rows' icon cells */
          color: var(
            --data-table-group-actions-color,
            var(--secondary-text-color)
          );
        }

        .sticky-group-header {
          position: absolute;
          top: 0;
          inset-inline-start: 0;
          z-index: 1;
          /* Match the top border of the group header rows it covers */
          border-top: 1px solid transparent;
          border-bottom: 1px solid var(--divider-color);
          background-color: var(--primary-background-color);
          will-change: transform;
        }

        .sticky-group-header .group-header {
          /* Don't paint over the bottom divider */
          background-color: transparent;
        }

        /* Keep focused rows clear of the sticky group header */
        lit-virtualizer.grouped {
          scroll-padding-top: var(--data-table-row-height, 52px);
        }

        :host {
          display: block;
        }

        .mdc-data-table {
          display: block;
          border-width: var(--data-table-border-width, 1px);
          height: 100%;
          /* For the scroll buttons over the heading row */
          position: relative;
        }
        .mdc-data-table__header-cell {
          overflow: hidden;
          position: relative;
        }
        .mdc-data-table__header-cell span {
          position: relative;
          left: 0px;
          inset-inline-start: 0px;
          inset-inline-end: initial;
        }

        .mdc-data-table__header-cell.sortable {
          cursor: pointer;
        }
        .mdc-data-table__header-cell span,
        .mdc-data-table__header-cell ha-svg-icon {
          transition: var(--float-start) 0.2s ease;
        }
        .mdc-data-table__header-cell--numeric ha-svg-icon {
          transition: var(--float-end) 0.2s ease;
        }
        .mdc-data-table__header-cell ha-svg-icon {
          top: calc(var(--ha-space-1) - 3px);
          position: absolute;
        }
        .mdc-data-table__header-cell.not-sorted ha-svg-icon {
          left: -20px;
          inset-inline-start: -20px;
          inset-inline-end: initial;
        }
        .mdc-data-table__header-cell.sortable:not(.not-sorted) span,
        .mdc-data-table__header-cell.sortable.not-sorted:hover span,
        .mdc-data-table__header-cell.sortable.not-sorted:focus-within span {
          left: 24px;
          inset-inline-start: 24px;
          inset-inline-end: initial;
        }
        .mdc-data-table__header-cell.sortable:not(.not-sorted) ha-svg-icon,
        .mdc-data-table__header-cell.sortable:hover.not-sorted ha-svg-icon,
        .mdc-data-table__header-cell.sortable:focus-within.not-sorted
          ha-svg-icon {
          left: 12px;
          inset-inline-start: 12px;
          inset-inline-end: initial;
        }
        .mdc-data-table__header-cell--numeric.not-sorted ha-svg-icon {
          right: -20px;
          inset-inline-end: -20px;
          inset-inline-start: initial;
        }
        .mdc-data-table__header-cell--numeric.sortable:not(.not-sorted)
          ha-svg-icon,
        .mdc-data-table__header-cell--numeric.sortable:hover.not-sorted
          ha-svg-icon,
        .mdc-data-table__header-cell--numeric.sortable:focus-within.not-sorted
          ha-svg-icon {
          right: 12px;
          inset-inline-end: 12px;
          inset-inline-start: initial;
        }
        .mdc-data-table__header-cell--numeric.sortable:not(.not-sorted) span,
        .mdc-data-table__header-cell--numeric.sortable:hover.not-sorted span,
        .mdc-data-table__header-cell--numeric.sortable:focus-within.not-sorted
          span {
          left: -24px;
          inset-inline-start: -24px;
          inset-inline-end: initial;
        }
        .table-header {
          border-bottom: 1px solid var(--divider-color);
        }
        ha-input-search {
          flex: 1;
          padding: var(--ha-space-3);
        }
        @media (min-width: 871px) {
          ha-input-search {
            --ha-input-search-height: 32px;
            --ha-input-search-border-radius: 10px;
          }
        }
        slot[name="header"] {
          display: block;
        }
        .center {
          text-align: center;
        }
        .primary {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .secondary {
          color: var(--secondary-text-color);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-top: 2px;
        }
        .secondary ha-svg-icon {
          --mdc-icon-size: 16px;
          vertical-align: text-bottom;
          margin-inline-end: 2px;
        }
        .scroller {
          flex: 1;
          min-height: 0;
          overflow: overlay !important;
        }

        .mdc-data-table__row,
        :host(:not([narrow])) .mdc-data-table__header-row {
          padding-left: var(--_inset-left);
          padding-right: var(--_inset-right);
        }

        .mdc-data-table__row:has(.group-header) {
          background: var(
            --ha-data-table-background,
            var(--primary-background-color)
          );
        }

        .mdc-data-table__table.auto-height .scroller {
          overflow-y: hidden !important;
        }

        .mdc-data-table__table.auto-height lit-virtualizer {
          overscroll-behavior-y: auto;
        }

        .grows {
          flex-grow: 1;
          flex-shrink: 1;
        }
        .forceLTR {
          direction: ltr;
        }
        .clickable {
          cursor: pointer;
        }
        lit-virtualizer {
          contain: size layout !important;
          overscroll-behavior: contain;
        }

        lit-virtualizer:focus,
        lit-virtualizer:focus-visible {
          outline: none;
        }

        ha-checkbox {
          padding: var(--ha-space-1);
        }

        /* A resizable heading fills the heading row's height, so its handle
           does too, with its content still in the middle */
        .mdc-data-table__header-cell--resizable {
          align-self: stretch;
          display: flex;
          align-items: center;
        }

        .mdc-data-table__header-cell--resizable > .heading-text {
          flex: 1;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .mdc-data-table__header-cell--resizable ha-svg-icon {
          top: 50%;
          transform: translateY(-50%);
        }

        /* With resizable-columns, a shared ha-resize-handle sits on each
           column's end edge, over the heading's sort button */
        .resize-handle {
          position: absolute;
          top: 0;
          bottom: 0;
          right: 0;
          inset-inline-end: 0;
          inset-inline-start: initial;
          z-index: 1;
          --ha-resize-handle-size: var(--data-table-resize-handle-size, 24px);
        }

        .mdc-data-table__header-row:hover .resize-handle,
        .mdc-data-table__header-row:focus-within .resize-handle {
          --ha-resize-handle-opacity: 1;
          --ha-resize-handle-transform: none;
        }

        /* End-aligned headings and values keep clear of the handle, with the
           same room at the start so they line up either way round */
        .mdc-data-table__header-cell--numeric.mdc-data-table__header-cell--resizable,
        .mdc-data-table__cell--numeric.mdc-data-table__cell--resizable {
          padding-left: var(--data-table-resize-handle-size, 24px);
          padding-right: var(--data-table-resize-handle-size, 24px);
        }

        .mdc-data-table__header-cell--numeric.mdc-data-table__header-cell--resizable.sortable:not(
            .not-sorted
          )
          ha-svg-icon,
        .mdc-data-table__header-cell--numeric.mdc-data-table__header-cell--resizable.sortable:hover.not-sorted
          ha-svg-icon,
        .mdc-data-table__header-cell--numeric.mdc-data-table__header-cell--resizable.sortable:focus-within.not-sorted
          ha-svg-icon {
          right: calc(
            var(--data-table-resize-handle-size, 24px) - var(--ha-space-1)
          );
          inset-inline-end: calc(
            var(--data-table-resize-handle-size, 24px) - var(--ha-space-1)
          );
          inset-inline-start: initial;
        }

        .mdc-data-table__table.resizing,
        .mdc-data-table__table.resizing * {
          cursor: col-resize;
          user-select: none;
          -webkit-user-select: none;
        }

        /* Only while Fit to content measures: nothing wraps, but line breaks
           a value keeps, such as the attributes', stay. Browsers without
           text-wrap-mode measure values as they wrap now */
        .measuring-fit .mdc-data-table__cell,
        .measuring-fit .mdc-data-table__cell * {
          text-wrap-mode: nowrap !important;
        }

        /* A line down through the rows at the edge being moved */
        .resize-guide {
          position: absolute;
          top: 0;
          bottom: 0;
          z-index: 2;
          width: 2px;
          margin-left: -1px;
          pointer-events: none;
          background-color: var(--primary-color);
        }

        .resize-guide[hidden] {
          display: none;
        }

        /* With scroll-edges, the fades from scrollFadeStyles, plus a solid
           strip that keeps the rows' scrollbar whole, below the heading row.
           The start fade begins after the pinned columns */
        .mdc-data-table__table.scroll-fade-start,
        .mdc-data-table__table.scroll-fade-end {
          mask-image:
            linear-gradient(
              var(--scroll-fade-direction),
              black var(--_pin-width, 0px),
              transparent var(--_pin-width, 0px),
              black calc(var(--_pin-width, 0px) + var(--scroll-fade-start)),
              black calc(100% - var(--scroll-fade-end)),
              transparent 100%
            ),
            linear-gradient(black, black);
          mask-size:
            100% 100%,
            var(--_scrollbar-size, 0px)
              calc(100% - var(--_header-row-height) - 1px);
          mask-position:
            0 0,
            var(--float-end, right) 0 bottom 0;
          mask-repeat: no-repeat;
        }

        /* Wider than scrollFadeStyles' fades, so they're noticed */
        .mdc-data-table__table.scroll-fade-start {
          --scroll-fade-start: var(--ha-space-8);
        }

        .mdc-data-table__table.scroll-fade-end {
          --scroll-fade-end: var(--ha-space-8);
        }

        /* The columns up to the main one stay at the start as the rest
           scroll past under them */
        .pinning .pinned {
          position: sticky;
          left: var(--_pin-offset);
          inset-inline-start: var(--_pin-offset);
          inset-inline-end: auto;
          z-index: 3;
        }

        /* Behind them, the whole height of each row, so taller cells passing
           under stay hidden, with the row's tint. Taking no room of its own */
        .pinning .mdc-data-table__header-row::before,
        .pinning
          lit-virtualizer
          .mdc-data-table__row:not(.group-header-row):not(.empty-row)::before {
          content: "";
          position: sticky;
          left: 0;
          inset-inline-start: 0;
          inset-inline-end: auto;
          z-index: 2;
          /* From the row's own edge, over its inset too */
          flex: 0 0 var(--_pin-width);
          align-self: stretch;
          margin-left: calc(-1 * var(--_pin-start, 0px));
          margin-right: calc(var(--_pin-start, 0px) - var(--_pin-width));
          margin-inline-start: calc(-1 * var(--_pin-start, 0px));
          margin-inline-end: calc(var(--_pin-start, 0px) - var(--_pin-width));
          box-sizing: border-box;
          background:
            linear-gradient(
              var(--_row-tint, transparent),
              var(--_row-tint, transparent)
            ),
            var(--ha-data-table-background, var(--data-table-background-color));
        }

        /* A line at their end while columns are scrolled under them */
        .pinning.pinned-scrolled .mdc-data-table__header-row::before,
        .pinning.pinned-scrolled
          lit-virtualizer
          .mdc-data-table__row:not(.group-header-row):not(.empty-row)::before {
          border-right: 1px solid var(--divider-color);
          border-inline-end: 1px solid var(--divider-color);
          border-inline-start: none;
        }

        /* Clear of the active row's outline and a focused row's ring, which
           it would otherwise cover. The start edge only clears while not
           scrolled, as once scrolled its outline is off-screen and a gap
           would expose cells passing underneath */
        .pinning
          lit-virtualizer
          .mdc-data-table__row--active:not(.group-header-row):not(
            .empty-row
          )::before {
          margin-block: 2px;
        }

        .pinning:not(.pinned-scrolled)
          lit-virtualizer
          .mdc-data-table__row--active:not(.group-header-row):not(
            .empty-row
          )::before {
          left: 2px;
          inset-inline-start: 2px;
          flex-basis: calc(var(--_pin-width) - 2px);
          margin-left: calc(2px - var(--_pin-start, 0px));
          margin-inline-start: calc(2px - var(--_pin-start, 0px));
          /* Right to left, margin-left and left are the end side's, so they
             go back to the rule above's */
          margin-inline-end: calc(var(--_pin-start, 0px) - var(--_pin-width));
          inset-inline-end: auto;
        }

        @supports selector(:has(*)) {
          .pinning
            lit-virtualizer
            .mdc-data-table__row:not(.group-header-row):not(.empty-row):has(
              .row-button:focus-visible
            )::before {
            margin-block: var(--ha-border-width-md);
          }

          .pinning:not(.pinned-scrolled)
            lit-virtualizer
            .mdc-data-table__row:not(.group-header-row):not(.empty-row):has(
              .row-button:focus-visible
            )::before {
            left: var(--ha-border-width-md);
            inset-inline-start: var(--ha-border-width-md);
            flex-basis: calc(var(--_pin-width) - var(--ha-border-width-md));
            margin-left: calc(
              var(--ha-border-width-md) - var(--_pin-start, 0px)
            );
            margin-inline-start: calc(
              var(--ha-border-width-md) - var(--_pin-start, 0px)
            );
            margin-inline-end: calc(var(--_pin-start, 0px) - var(--_pin-width));
            inset-inline-end: auto;
          }
        }

        /* The sticky group header and the resize guide stay over them */
        .pinning .sticky-group-header {
          z-index: 4;
        }

        .pinning .resize-guide {
          z-index: 5;
        }

        /* Keep what the keyboard focuses clear of the pinned columns */
        .pinning .scroller,
        .pinning .mdc-data-table__header-row {
          scroll-padding-inline-start: var(--_pin-width, 0px);
        }

        /* With scroll-edges, a button over each end of the header row
           scrolls it, while there's more to scroll that way. They're drawn
           only while the pointer is over the table, or one has focus. Touch
           screens swipe, so they only show with a mouse or trackpad */
        .scroll-button {
          display: none;
          position: absolute;
          z-index: 2;
          top: calc(var(--_table-top, 0px) + var(--_header-row-height) / 2);
          transform: translateY(-50%);
          --ha-icon-button-size: 32px;
          --mdc-icon-size: 20px;
          border-radius: var(--ha-border-radius-pill);
          background-color: var(--ha-color-fill-neutral-normal-resting);
          color: var(--ha-color-on-neutral-normal);
          /* The ring keeps them clear of a dark table, where the fill is
             close to its background */
          box-shadow:
            0 0 0 1px var(--ha-color-border-neutral-quiet),
            var(--ha-box-shadow-s);
          opacity: 0;
          visibility: hidden;
          transition:
            opacity var(--ha-animation-duration-fast) ease-out,
            visibility 0s linear var(--ha-animation-duration-fast);
        }

        .scroll-button:hover {
          background-color: var(--ha-color-fill-neutral-normal-hover);
        }

        /* Away from the table it isn't drawn, but stays in the Tab order, so
           the keyboard can still reach it */
        .scroll-button.shown {
          visibility: visible;
          transition:
            opacity var(--ha-animation-duration-fast) ease-out,
            visibility 0s;
        }

        .mdc-data-table:hover .scroll-button.shown,
        .scroll-button.shown:focus-within {
          opacity: 1;
        }

        /* After the pinned columns, where the scrolled ones start */
        .scroll-start {
          left: calc(var(--_pin-width, 0px) + var(--ha-space-1));
          inset-inline-start: calc(var(--_pin-width, 0px) + var(--ha-space-1));
          inset-inline-end: initial;
        }

        .scroll-end {
          right: var(--ha-space-1);
          inset-inline-end: var(--ha-space-1);
          inset-inline-start: initial;
        }

        @media (hover: hover) and (pointer: fine) {
          .scroll-button {
            display: block;
          }

          /* The buttons and fades stand in for the sideways scrollbar.
             haStyleScrollbar's scrollbar-width and scrollbar-color turn off
             the -webkit- scrollbar rules in Chrome, so they go back to auto
             here, and only the sideways bar hides. Firefox can't hide one
             direction, so it keeps its scrollbar */
          @supports selector(::-webkit-scrollbar) {
            .mdc-data-table__table.scroll-edges .scroller {
              scrollbar-width: auto;
              scrollbar-color: auto;
            }

            .mdc-data-table__table.scroll-edges
              .scroller::-webkit-scrollbar:horizontal {
              height: 0;
            }
          }
        }
        @media (forced-colors: active) {
          .resize-guide {
            forced-color-adjust: none;
            background-color: Highlight;
          }
        }
      `,
      scrollFadeStyles,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-data-table": HaDataTable;
  }

  // for fire event
  interface HASSDomEvents {
    "retry-load": undefined;
    "column-widths-changed": ColumnWidthsChangedEvent;
    "selection-changed": SelectionChangedEvent;
    "row-click": RowClickedEvent;
    "sorting-changed": SortingChangedEvent;
    "collapsed-changed": CollapsedChangedEvent;
  }
}
