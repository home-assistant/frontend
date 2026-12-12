import type { ContextType } from "@lit/context";
import { mdiFilterVariantRemove } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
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
import { computeStateDomain } from "../common/entity/compute_state_domain";
import { stringCompare } from "../common/string/compare";
import { deepEqual } from "../common/util/deep-equal";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../data/context";
import type { ListFilterValue } from "../data/data_table_filters";
import {
  hasFilterSelection,
  listFilterCount,
  listFilterValue,
  matchesListFilter,
} from "../data/data_table_filters";
import type { RelatedResult } from "../data/search";
import { findRelated } from "../data/search";
import "./ha-expansion-panel";
import "./ha-filter-list";
import type { FilterListItem } from "./ha-filter-list";
import "./ha-state-icon";

@customElement("ha-filter-entities")
export class HaFilterEntities extends LitElement {
  @consume({ context: statesContext, subscribe: true })
  @state()
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: formattersContext, subscribe: true })
  @state()
  private _formatters!: ContextType<typeof formattersContext>;

  @consume({ context: internationalizationContext, subscribe: true })
  @state()
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  // A plain list of entity ids is sent while patterns are off
  @property({ attribute: false }) public value?: string[] | ListFilterValue;

  @property() public type?: keyof RelatedResult;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, reflect: true }) public expanded = false;

  /** Lets free text be picked too, which sends a list filter value */
  @property({ type: Boolean, attribute: "allow-patterns" })
  public allowPatterns = false;

  @state() private _search = "";

  private _content = createRef<HTMLElement>();

  private _panel = new FilterPanelController(this, this._content);

  private _relatedRequestId = 0;

  public connectedCallback() {
    super.connectedCallback();

    // The config pages are cached, so an item may have been edited while this
    // filter was not on screen
    if (this.hasUpdated && hasFilterSelection(this.value)) {
      this._findRelated();
    }
  }

  public willUpdate(properties: PropertyValues<this>) {
    super.willUpdate(properties);

    if (
      properties.has("value") &&
      !deepEqual(this.value, properties.get("value"))
    ) {
      this._findRelated();
    }
  }

  protected render() {
    const count = listFilterCount(listFilterValue(this.value));
    return html`
      <ha-expansion-panel
        left-chevron
        .expanded=${this.expanded}
        @expanded-changed=${this._expandedChanged}
      >
        <div slot="header" class="header">
          ${this._i18n.localize("ui.panel.config.entities.caption")}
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
          ? html`
              <div class="content" ${ref(this._content)}>
                <ha-filter-list
                  virtualized
                  .items=${this._entities(
                    this._states,
                    this._formatters,
                    this.type,
                    this._i18n.locale.language
                  )}
                  .value=${listFilterValue(this.value)}
                  .label=${this._i18n.localize("ui.panel.config.entities.caption")}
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

  private _searchChanged(ev: HASSDomEvent<{ search: string }>) {
    this._search = ev.detail.search;
  }

  private _valueChanged(ev: HASSDomEvent<{ value: ListFilterValue }>) {
    const value = ev.detail.value;
    this.value = this.allowPatterns ? value : (value.ids ?? []);
  }

  private _expandedChanged(ev) {
    this.expanded = ev.detail.expanded;
  }

  private _entities = memoizeOne(
    (
      states: ContextType<typeof statesContext>,
      formatters: ContextType<typeof formattersContext>,
      type: this["type"],
      language: string | undefined
    ): FilterListItem[] =>
      Object.values(states)
        .filter((stateObj) => !type || computeStateDomain(stateObj) !== type)
        .map((stateObj) => ({
          value: stateObj.entity_id,
          label: formatters.formatEntityName(stateObj),
          keywords: [stateObj.entity_id],
          icon: html`<ha-state-icon
            slot="start"
            .stateObj=${stateObj}
          ></ha-state-icon>`,
        }))
        .sort((a, b) => stringCompare(a.label, b.label, language))
  );

  private async _findRelated() {
    const requestId = ++this._relatedRequestId;
    const relatedPromises: Promise<RelatedResult>[] = [];
    const value = listFilterValue(this.value);

    if (!hasFilterSelection(value)) {
      this.value = this.allowPatterns ? undefined : [];
      fireEvent(this, "data-table-filter-changed", {
        value: this.allowPatterns ? undefined : [],
        items: undefined,
      });
      return;
    }

    if (this.type) {
      const ids = new Set(value?.ids);
      // Patterns match the texts the list shows: the name and the entity ID
      if (value?.patterns?.length) {
        const patterns = { patterns: value.patterns };
        for (const item of this._entities(
          this._states,
          this._formatters,
          this.type,
          this._i18n.locale.language
        )) {
          if (
            matchesListFilter(
              patterns,
              [],
              [item.label, ...(item.keywords ?? [])]
            )
          ) {
            ids.add(item.value);
          }
        }
      }
      for (const entityId of ids) {
        relatedPromises.push(findRelated(this._api, "entity", entityId));
      }
    }

    const results = await Promise.all(relatedPromises);

    // The value changed while this lookup ran
    if (requestId !== this._relatedRequestId) {
      return;
    }

    const items = new Set<string>();
    for (const result of results) {
      if (result[this.type!]) {
        result[this.type!]!.forEach((item) => items.add(item));
      }
    }

    fireEvent(this, "data-table-filter-changed", {
      value: this.allowPatterns ? value : this.value,
      items: this.type ? items : undefined,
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
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-filter-entities": HaFilterEntities;
  }
}
