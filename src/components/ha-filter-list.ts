import type { ContextType } from "@lit/context";
import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { arrayWith, arrayWithout } from "../common/array/array-with";
import { FILTER_SEARCH_MIN_OPTIONS } from "../common/controllers/filter-panel-controller";
import { consume } from "../common/decorators/consume";
import { fireEvent } from "../common/dom/fire_event";
import { internationalizationContext } from "../data/context";
import type { ListFilterValue } from "../data/data_table_filters";
import { NO_VALUE_ID, wildcardRegExp } from "../data/data_table_filters";
import type { HaInputSearch } from "./input/ha-input-search";
import "./input/ha-input-search";
import "./item/ha-list-item-option";
import type { HaListBase } from "./list/ha-list-base";
import "./list/ha-list-selectable";
import "./list/ha-list-selectable-virtualized";
import type {
  HaListVirtualized,
  HaListVirtualizedItem,
} from "./list/ha-list-virtualized";

export interface FilterListItem {
  value: string;
  label: string;
  /** A second line under the label, matched by the search too */
  secondary?: string;
  /**
   * More words the search matches, not shown. The value isn't matched, so a
   * filter adds it here when it's readable, like an entity ID
   */
  keywords?: string[];
  /** Rendered as it is, so it sets `slot="start"` itself */
  icon?: TemplateResult;
  /** Replaces the label in the headline, so it sets `slot="headline"` itself */
  headline?: TemplateResult;
  /** Replaces the secondary line, so it sets `slot="supporting-text"` itself */
  supporting?: TemplateResult;
}

interface FilterListRow extends HaListVirtualizedItem {
  kind: "item" | "none" | "match" | "pattern";
  item?: FilterListItem;
  /** The text of a match or pattern row */
  text?: string;
}

const PATTERN_ID_PREFIX = "\u0000pattern:";

const MATCH_ID = "\u0000match";

declare global {
  interface HASSDomEvents {
    "filter-list-value-changed": { value: ListFilterValue };
    "filter-list-search-changed": { search: string };
  }
}

@customElement("ha-filter-list")
export class HaFilterList extends LitElement {
  @consume({ context: internationalizationContext, subscribe: true })
  @state()
  private _i18n!: ContextType<typeof internationalizationContext>;

  @property({ attribute: false }) public items: FilterListItem[] = [];

  @property({ attribute: false }) public value?: ListFilterValue;

  /** Adds an option for the items without any value, labelled with this */
  @property({ attribute: "none-label" }) public noneLabel?: string;

  @property({ type: Boolean }) public virtualized = false;

  /** Lets the search text be picked as a pattern, where `*` matches anything */
  @property({ type: Boolean, attribute: "allow-patterns" })
  public allowPatterns = false;

  /** The accessible name of the list */
  @property() public label?: string;

  /** The search text. A filter keeps it, as the list is removed on collapse */
  @property() public search = "";

  @query("ha-list-selectable, ha-list-selectable-virtualized")
  private _list?: HTMLElement;

  @query("ha-input-search") private _searchInput?: HaInputSearch;

  // The row to focus once the value changes, as the focused match or pattern
  // row is removed: the new pattern's row by id, or else the row that takes
  // the removed one's place
  private _refocus?: { id?: string; index: number };

  protected updated(changedProps: Map<PropertyKey, unknown>) {
    super.updated(changedProps);

    if (changedProps.has("value")) {
      // The rows don't change with the value, so render the selection again
      if (this.virtualized) {
        (
          this._list as
            (HTMLElement & { requestRowsUpdate?: () => void }) | undefined
        )?.requestRowsUpdate?.();
      }
      if (this._refocus) {
        this._focusRow(this._refocus);
        this._refocus = undefined;
      }
    }
  }

  private async _focusRow(target: { id?: string; index: number }) {
    const list = this._list as HaListBase | undefined;
    if (!list) {
      return;
    }
    await list.updateComplete;
    if (this.virtualized) {
      // The virtualizer renders the new rows in its own update
      await (
        (list as HaListVirtualized).scrollElement as LitElement | undefined
      )?.updateComplete;
    }
    // Focus moved on, like to the search, so leave it there
    if (this.shadowRoot?.activeElement) {
      return;
    }
    const rows = this._currentRows();
    const byId = target.id ? rows.findIndex((row) => row.id === target.id) : -1;
    const index = byId !== -1 ? byId : Math.min(target.index, rows.length - 1);
    if (index >= 0) {
      list.focusItemAtIndex(index);
    } else {
      this._searchInput?.focus();
    }
  }

  protected render() {
    const rows = this._currentRows();
    return html`
      ${
        this.search ||
        this.allowPatterns ||
        this.items.length > FILTER_SEARCH_MIN_OPTIONS
          ? html`<ha-input-search
              appearance="outlined"
              .value=${this.search}
              @input=${this._handleSearchChange}
              @keydown=${this._handleSearchKeydown}
            ></ha-input-search>`
          : nothing
      }
      ${
        this.allowPatterns
          ? html`<p class="helper">
              ${this._i18n.localize(
                "ui.components.subpage-data-table.pattern_helper"
              )}
            </p>`
          : nothing
      }
      ${
        this.virtualized
          ? html`<ha-list-selectable-virtualized
              multi
              aria-label=${ifDefined(this.label)}
              .rows=${rows}
              .rowRenderer=${this._renderRow}
              @ha-list-item-selected=${this._handleToggled}
              @ha-list-item-deselected=${this._handleToggled}
            ></ha-list-selectable-virtualized>`
          : html`<ha-list-selectable
              multi
              aria-label=${ifDefined(this.label)}
              @ha-list-item-selected=${this._handleToggled}
              @ha-list-item-deselected=${this._handleToggled}
            >
              ${repeat(
                rows,
                (row) => row.id,
                (row) => this._renderOption(row, false)
              )}
            </ha-list-selectable>`
      }
    `;
  }

  private _renderRow = (row?: FilterListRow) =>
    row ? this._renderOption(row, true) : nothing;

  private _renderOption(row: FilterListRow, fill: boolean) {
    return html`<ha-list-item-option
      style=${ifDefined(fill ? "width: 100%;" : undefined)}
      appearance="checkbox"
      selection-position="end"
      .value=${row.id}
      .selected=${this._isSelected(row)}
    >
      ${this._renderContent(row)}
    </ha-list-item-option>`;
  }

  private _renderContent(row: FilterListRow) {
    if (row.kind === "none") {
      return html`<span slot="headline">${this.noneLabel}</span>`;
    }
    if (row.kind === "match") {
      return html`<span slot="headline"
        >${this._i18n.localize(
          "ui.components.subpage-data-table.match_pattern",
          { pattern: row.text }
        )}</span
      >`;
    }
    if (row.kind === "pattern") {
      return html`<span slot="headline">${row.text}</span>`;
    }
    const item = row.item!;
    return html`${item.icon ?? nothing}
    ${item.headline ?? html`<span slot="headline">${item.label}</span>`}
    ${
      item.supporting ??
      (item.secondary
        ? html`<span slot="supporting-text">${item.secondary}</span>`
        : nothing)
    }`;
  }

  private _isSelected(row: FilterListRow): boolean {
    switch (row.kind) {
      case "none":
        return this.value?.none ?? false;
      case "pattern":
        return true;
      case "match":
        return false;
      default:
        return this.value?.ids?.includes(row.id) ?? false;
    }
  }

  private _currentRows(): FilterListRow[] {
    return this._rows(
      this.items,
      this.search,
      this.noneLabel,
      this.allowPatterns,
      this.value?.patterns
    );
  }

  private _rows = memoizeOne(
    (
      items: FilterListItem[],
      search: string,
      noneLabel: string | undefined,
      allowPatterns: boolean,
      patterns: string[] | undefined
    ): FilterListRow[] => {
      const filter = search.toLowerCase();
      // While typing a pattern, the list shows what it would match, which
      // tests each text on its own, as the filter does
      const regExp =
        allowPatterns && filter.includes("*")
          ? wildcardRegExp(filter.trim())
          : undefined;
      const matchesSearch = (texts: string[]) =>
        regExp
          ? texts.some((text) => regExp.test(text))
          : texts.join(" ").includes(filter);
      const rows: FilterListRow[] = [];

      if (allowPatterns) {
        const text = search.trim();
        if (text && !patterns?.includes(text)) {
          rows.push({
            id: MATCH_ID,
            interactive: true,
            kind: "match",
            text,
          });
        }
        for (const pattern of patterns ?? []) {
          rows.push({
            id: `${PATTERN_ID_PREFIX}${pattern}`,
            interactive: true,
            kind: "pattern",
            text: pattern,
          });
        }
      }

      if (noneLabel && noneLabel.toLowerCase().includes(filter)) {
        rows.push({ id: NO_VALUE_ID, interactive: true, kind: "none" });
      }

      for (const item of items) {
        if (
          !filter ||
          matchesSearch(
            [item.label, item.secondary, ...(item.keywords ?? [])]
              .filter((text): text is string => !!text)
              .map((text) => text.toLowerCase())
          )
        ) {
          rows.push({
            id: item.value,
            interactive: true,
            kind: "item",
            item,
          });
        }
      }
      return rows;
    }
  );

  private _handleToggled(ev: CustomEvent<number>) {
    const row = this._currentRows()[ev.detail];
    if (!row) {
      return;
    }
    const selected = ev.type === "ha-list-item-selected";
    const value = this.value ?? {};

    if (
      (row.kind === "match" || row.kind === "pattern") &&
      this._list?.matches(":focus-within")
    ) {
      this._refocus = {
        id:
          row.kind === "match" ? `${PATTERN_ID_PREFIX}${row.text}` : undefined,
        index: ev.detail,
      };
    }

    let next: ListFilterValue;
    if (row.kind === "none") {
      next = { ...value, none: selected };
    } else if (row.kind === "match") {
      if (!selected) {
        return;
      }
      next = { ...value, patterns: arrayWith(value.patterns, row.text!) };
      this._setSearch("");
    } else if (row.kind === "pattern") {
      next = { ...value, patterns: arrayWithout(value.patterns, row.text!) };
    } else {
      next = {
        ...value,
        ids: selected
          ? arrayWith(value.ids, row.id)
          : arrayWithout(value.ids, row.id),
      };
    }
    fireEvent(this, "filter-list-value-changed", { value: next });
  }

  private _handleSearchChange(ev: InputEvent) {
    this._setSearch((ev.target as HaInputSearch).value ?? "");
  }

  private _setSearch(search: string) {
    this.search = search;
    fireEvent(this, "filter-list-search-changed", { search });
  }

  private _handleSearchKeydown(ev: KeyboardEvent) {
    if (ev.key === "ArrowDown" && this._list) {
      ev.preventDefault();
      this._list.focus();
    }
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }
    ha-input-search {
      display: block;
      padding: var(--ha-space-1) var(--ha-space-2) 0;
    }
    .helper {
      margin: 0;
      padding: var(--ha-space-1) var(--ha-space-4) 0;
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s);
    }
    ha-list-selectable-virtualized {
      flex: 1;
      min-height: 0;
    }
    ha-list-selectable {
      display: flex;
      flex: 1;
      min-height: 0;
    }
    ha-list-selectable::part(base) {
      flex: 1;
      min-height: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-filter-list": HaFilterList;
  }
}
