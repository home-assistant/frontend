import type { ContextType } from "@lit/context";
import { mdiFilterVariantRemove } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import { createRef, ref } from "lit/directives/ref";
import memoizeOne from "memoize-one";
import {
  FILTER_SEARCH_MIN_OPTIONS,
  FilterPanelController,
  filterPanelStyles,
} from "../common/controllers/filter-panel-controller";
import { arrayWith, arrayWithout } from "../common/array/array-with";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomEvent,
} from "../common/dom/fire_event";
import { fireEvent } from "../common/dom/fire_event";
import { consume } from "../common/decorators/consume";
import { internationalizationContext } from "../data/context";
import type { ListFilterValue } from "../data/data_table_filters";
import {
  listFilterEventValue,
  listFilterValue,
  NO_VALUE_ID,
} from "../data/data_table_filters";
import "./ha-expansion-panel";
import "./ha-icon";
import "./ha-icon-button";
import "./ha-svg-icon";
import "./input/ha-input-search";
import type { HaInputSearch } from "./input/ha-input-search";
import "./item/ha-list-item-option";
import type { HaListItemOption } from "./item/ha-list-item-option";
import "./list/ha-list-selectable";
import type { HaListSelectable } from "./list/ha-list-selectable";

export interface FilterStateOption {
  value: any;
  label?: string;
  /** A second line under the label, matched by the search too */
  description?: string;
  /** More words the search matches, not shown */
  keywords?: string[];
  /** An icon name, like `mdi:eye` */
  icon?: string;
  /** An icon path, like `mdiEye` */
  iconPath?: string;
}

@customElement("ha-filter-states")
export class HaFilterStates extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  protected _i18n!: ContextType<typeof internationalizationContext>;

  @property() public label?: string;

  /** Adds an option for the items without any value, labelled with this */
  @property({ attribute: "none-label" }) public noneLabel?: string;

  // A plain list of ids is still accepted
  @property({ attribute: false }) public value?: string[] | ListFilterValue;

  @property({ attribute: false }) public states?: FilterStateOption[];

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, reflect: true }) public expanded = false;

  @state() private _filter = "";

  private _content = createRef<HTMLElement>();

  private _panel = new FilterPanelController(this, this._content);

  protected render() {
    if (!this.states) {
      return nothing;
    }
    return html`
      <ha-expansion-panel
        left-chevron
        .expanded=${this.expanded}
        @expanded-changed=${this._expandedChanged}
      >
        <div slot="header" class="header">
          ${this.label}
          ${
            this._count
              ? html`<div class="badge">${this._count}</div>
                  <ha-icon-button
                    .path=${mdiFilterVariantRemove}
                    .label=${this._i18n.localize(
                      "ui.components.subpage-data-table.clear_filter"
                    )}
                    @click=${this._clearFilter}
                  ></ha-icon-button>`
              : nothing
          }
        </div>
      </ha-expansion-panel>
      ${
        this._panel.showContent
          ? html`
              <div class="content" ${ref(this._content)}>
                ${
                  this._filter || this.states.length > FILTER_SEARCH_MIN_OPTIONS
                    ? html`<ha-input-search
                        appearance="outlined"
                        .value=${this._filter}
                        @input=${this._handleSearchChange}
                      ></ha-input-search>`
                    : nothing
                }
                <ha-list-selectable
                  multi
                  aria-label=${ifDefined(this.label)}
                  @ha-list-item-selected=${this._handleItemToggled}
                  @ha-list-item-deselected=${this._handleItemToggled}
                >
                  ${
                    this.noneLabel && this._matches(this.noneLabel)
                      ? html`<ha-list-item-option
                          appearance="checkbox"
                          selection-position="end"
                          .value=${NO_VALUE_ID}
                          .selected=${this._listValue?.none ?? false}
                        >
                          <span slot="headline">${this.noneLabel}</span>
                        </ha-list-item-option>`
                      : nothing
                  }
                  ${this._shownStates(this.states, this._filter).map(
                    (item) =>
                      html`<ha-list-item-option
                        appearance="checkbox"
                        selection-position="end"
                        .value=${item.value}
                        .selected=${this._listValue?.ids?.includes(item.value) ?? false}
                      >
                        ${
                          item.iconPath
                            ? html`<ha-svg-icon
                                slot="start"
                                .path=${item.iconPath}
                              ></ha-svg-icon>`
                            : item.icon
                              ? html`<ha-icon
                                  slot="start"
                                  .icon=${item.icon}
                                ></ha-icon>`
                              : nothing
                        }
                        <span slot="headline">${item.label}</span>
                        ${
                          item.description
                            ? html`<span slot="supporting-text"
                                >${item.description}</span
                              >`
                            : nothing
                        }
                      </ha-list-item-option>`
                  )}
                </ha-list-selectable>
              </div>
            `
          : nothing
      }
    `;
  }

  private _matches(text: string): boolean {
    return text.toLowerCase().includes(this._filter);
  }

  private _shownStates = memoizeOne(
    (states: FilterStateOption[], filter: string): FilterStateOption[] =>
      filter
        ? states.filter((item) =>
            [
              item.label,
              item.description,
              String(item.value),
              ...(item.keywords ?? []),
            ]
              .join(" ")
              .toLowerCase()
              .includes(filter)
          )
        : states
  );

  private _handleSearchChange(ev: HASSDomCurrentTargetEvent<HaInputSearch>) {
    this._filter = (ev.currentTarget.value ?? "").toLowerCase();
  }

  private get _listValue(): ListFilterValue | undefined {
    return listFilterValue(this.value);
  }

  private get _count(): number {
    const value = this._listValue;
    return (value?.ids?.length || 0) + (value?.none ? 1 : 0);
  }

  private _setValue(value: ListFilterValue) {
    this.value = value;
    fireEvent(this, "data-table-filter-changed", {
      value: listFilterEventValue(value),
      items: undefined,
    });
  }

  private _expandedChanged(ev) {
    this.expanded = ev.detail.expanded;
  }

  private _handleItemToggled(
    ev: HASSDomEvent<number> & HASSDomCurrentTargetEvent<HaListSelectable>
  ) {
    const itemValue = (
      ev.currentTarget.items[ev.detail] as HaListItemOption | undefined
    )?.value;
    if (!itemValue) {
      return;
    }

    if (itemValue === NO_VALUE_ID) {
      this._setValue({
        ...this._listValue,
        none: ev.type === "ha-list-item-selected",
      });
      return;
    }

    const value = this._listValue ?? {};
    this._setValue({
      ...value,
      ids:
        ev.type === "ha-list-item-selected"
          ? arrayWith(value.ids, itemValue)
          : arrayWithout(value.ids, itemValue),
    });
  }

  private _clearFilter(ev) {
    ev.preventDefault();
    this.value = undefined;
    fireEvent(this, "data-table-filter-changed", {
      value: undefined,
      items: undefined,
    });
  }

  static get styles(): CSSResultGroup {
    return [
      filterPanelStyles,
      css`
        ha-list-selectable {
          display: flex;
          flex: 1;
          min-height: 0;
        }
        ha-list-selectable::part(base) {
          flex: 1;
          min-height: 0;
        }
        .header {
          display: flex;
          align-items: center;
        }
        ha-input-search {
          display: block;
          padding: var(--ha-space-1) var(--ha-space-2) 0;
        }
        .header ha-icon-button {
          margin-inline-start: auto;
          margin-inline-end: 8px;
        }
        .badge {
          display: inline-block;
          margin-left: 8px;
          margin-inline-start: 8px;
          margin-inline-end: 0;
          min-width: 16px;
          box-sizing: border-box;
          border-radius: var(--ha-border-radius-circle);
          font-size: var(--ha-font-size-xs);
          font-weight: var(--ha-font-weight-normal);
          background-color: var(--primary-color);
          line-height: var(--ha-line-height-normal);
          text-align: center;
          padding: 0px 2px;
          color: var(--text-primary-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-filter-states": HaFilterStates;
  }
}
