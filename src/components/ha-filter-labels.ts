import type { ContextType } from "@lit/context";
import { mdiCog, mdiFilterVariantRemove } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { createRef, ref } from "lit/directives/ref";
import memoizeOne from "memoize-one";
import { consume } from "../common/decorators/consume";
import {
  FilterPanelController,
  filterPanelStyles,
} from "../common/controllers/filter-panel-controller";
import type { HASSDomEvent } from "../common/dom/fire_event";
import { fireEvent } from "../common/dom/fire_event";
import { navigate } from "../common/navigate";
import { stringCompare } from "../common/string/compare";
import { internationalizationContext, labelsContext } from "../data/context";
import type { ListFilterValue } from "../data/data_table_filters";
import {
  listFilterCount,
  listFilterEventValue,
  listFilterValue,
} from "../data/data_table_filters";
import type { LabelRegistryEntry } from "../data/label/label_registry";
import "./ha-expansion-panel";
import "./ha-filter-list";
import type { FilterListItem } from "./ha-filter-list";
import "./ha-icon";
import "./ha-icon-button";
import "./ha-label";
import "./item/ha-list-item-button";
import "./list/ha-list-base";

@customElement("ha-filter-labels")
export class HaFilterLabels extends LitElement {
  // A plain list of label ids is still accepted from stored filters
  @property({ attribute: false }) public value?: ListFilterValue | string[];

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, reflect: true }) public expanded = false;

  /** Lets free text be picked too */
  @property({ type: Boolean, attribute: "allow-patterns" })
  public allowPatterns = false;

  @consume({ context: internationalizationContext, subscribe: true })
  @state()
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: labelsContext, subscribe: true })
  @state()
  private _labels?: LabelRegistryEntry[];

  @state() private _search = "";

  private _content = createRef<HTMLElement>();

  private _panel = new FilterPanelController(this, this._content);

  private _items = memoizeOne(
    (labels: LabelRegistryEntry[], language: string | undefined) =>
      [...labels]
        .sort((a, b) =>
          stringCompare(a.name || a.label_id, b.name || b.label_id, language)
        )
        .map((label): FilterListItem => ({
          value: label.label_id,
          label: label.name,
          keywords: [label.label_id],
          headline: html`<ha-label
            slot="headline"
            .color=${label.color}
            .description=${label.description}
          >
            ${
              label.icon
                ? html`<ha-icon slot="icon" .icon=${label.icon}></ha-icon>`
                : nothing
            }
            ${label.name}
          </ha-label>`,
        }))
  );

  protected render() {
    const value = listFilterValue(this.value);
    const count = listFilterCount(value);
    return html`
      <ha-expansion-panel
        left-chevron
        .expanded=${this.expanded}
        @expanded-changed=${this._expandedChanged}
      >
        <div slot="header" class="header">
          ${this._i18n.localize("ui.panel.config.labels.caption")}
          ${
            count
              ? html`<div class="badge">${count}</div>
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
          ? html`<div class="content" ${ref(this._content)}>
              <ha-filter-list
                .items=${this._items(this._labels || [], this._i18n.locale.language)}
                .value=${value}
                .noneLabel=${this._i18n.localize(
                  "ui.components.subpage-data-table.no_label"
                )}
                .label=${this._i18n.localize("ui.panel.config.labels.caption")}
                .search=${this._search}
                .allowPatterns=${this.allowPatterns}
                @filter-list-search-changed=${this._searchChanged}
                @filter-list-value-changed=${this._valueChanged}
              ></ha-filter-list>
              <ha-list-base>
                <ha-list-item-button @click=${this._manageLabels}>
                  <ha-svg-icon slot="start" .path=${mdiCog}></ha-svg-icon>
                  <span slot="headline"
                    >${this._i18n.localize("ui.panel.config.labels.manage_labels")}</span
                  >
                </ha-list-item-button>
              </ha-list-base>
            </div>`
          : nothing
      }
    `;
  }

  private _manageLabels() {
    navigate("/config/labels");
  }

  private _expandedChanged(ev) {
    this.expanded = ev.detail.expanded;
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
        .warning {
          color: var(--error-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-filter-labels": HaFilterLabels;
  }
}
