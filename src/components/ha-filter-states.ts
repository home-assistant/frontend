import type { ContextType } from "@lit/context";
import { mdiFilterVariantRemove } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { createRef, ref } from "lit/directives/ref";
import memoizeOne from "memoize-one";
import {
  FilterPanelController,
  filterPanelStyles,
} from "../common/controllers/filter-panel-controller";
import type { HASSDomEvent } from "../common/dom/fire_event";
import { fireEvent } from "../common/dom/fire_event";
import { consume } from "../common/decorators/consume";
import { internationalizationContext } from "../data/context";
import type { ListFilterValue } from "../data/data_table_filters";
import {
  listFilterCount,
  listFilterEventValue,
  listFilterValue,
} from "../data/data_table_filters";
import "./ha-expansion-panel";
import "./ha-filter-list";
import type { FilterListItem } from "./ha-filter-list";
import "./ha-icon";
import "./ha-icon-button";
import "./ha-svg-icon";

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

  /** Lets free text be picked too */
  @property({ type: Boolean, attribute: "allow-patterns" })
  public allowPatterns = false;

  @state() private _search = "";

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
                <ha-filter-list
                  .items=${this._items(this.states)}
                  .value=${this._listValue}
                  .noneLabel=${this.noneLabel}
                  .label=${this.label}
                  .search=${this._search}
                  .allowPatterns=${this.allowPatterns}
                  @filter-list-search-changed=${this._searchChanged}
                  @filter-list-value-changed=${this._valueChanged}
                ></ha-filter-list>
              </div>
            `
          : nothing
      }
    `;
  }

  private _items = memoizeOne((states: FilterStateOption[]): FilterListItem[] =>
    states.map((item) => ({
      value: String(item.value),
      label: item.label ?? "",
      secondary: item.description,
      keywords: [String(item.value), ...(item.keywords ?? [])],
      icon: item.iconPath
        ? html`<ha-svg-icon slot="start" .path=${item.iconPath}></ha-svg-icon>`
        : item.icon
          ? html`<ha-icon slot="start" .icon=${item.icon}></ha-icon>`
          : undefined,
    }))
  );

  private get _listValue(): ListFilterValue | undefined {
    return listFilterValue(this.value);
  }

  private get _count(): number {
    return listFilterCount(this._listValue);
  }

  private _searchChanged(ev: HASSDomEvent<{ search: string }>) {
    this._search = ev.detail.search;
  }

  private _valueChanged(ev: HASSDomEvent<{ value: ListFilterValue }>) {
    this._setValue(ev.detail.value);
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
        .header {
          display: flex;
          align-items: center;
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
