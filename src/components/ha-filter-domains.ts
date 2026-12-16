import type { ContextType } from "@lit/context";
import { mdiFilterVariantRemove } from "@mdi/js";
import type { CSSResultGroup } from "lit";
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
import { computeDomain } from "../common/entity/compute_domain";
import { stringCompare } from "../common/string/compare";
import type { LocalizeFunc } from "../common/translations/localize";
import { internationalizationContext, statesContext } from "../data/context";
import type { ListFilterValue } from "../data/data_table_filters";
import {
  hasFilterSelection,
  listFilterCount,
  listFilterValue,
} from "../data/data_table_filters";
import { domainToName } from "../data/integration";
import "./ha-domain-icon";
import "./ha-expansion-panel";
import "./ha-filter-list";
import type { FilterListItem } from "./ha-filter-list";

@customElement("ha-filter-domains")
export class HaFilterDomains extends LitElement {
  @consume({ context: statesContext, subscribe: true })
  @state()
  private _states!: ContextType<typeof statesContext>;

  @consume({ context: internationalizationContext, subscribe: true })
  @state()
  private _i18n!: ContextType<typeof internationalizationContext>;

  // A plain list of domains is sent while patterns are off
  @property({ attribute: false }) public value?: string[] | ListFilterValue;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, reflect: true }) public expanded = false;

  /** Lets free text be picked too, which sends a list filter value */
  @property({ type: Boolean, attribute: "allow-patterns" })
  public allowPatterns = false;

  @state() private _search = "";

  private _content = createRef<HTMLElement>();

  private _panel = new FilterPanelController(this, this._content);

  protected render() {
    const count = listFilterCount(listFilterValue(this.value));
    return html`
      <ha-expansion-panel
        left-chevron
        .expanded=${this.expanded}
        @expanded-changed=${this._expandedChanged}
      >
        <div slot="header" class="header">
          ${this._i18n.localize("ui.panel.config.domains.caption")}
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
                .items=${this._domains(
                  this._states,
                  this._i18n.localize,
                  this._i18n.locale.language
                )}
                .value=${listFilterValue(this.value)}
                .label=${this._i18n.localize("ui.panel.config.domains.caption")}
                .search=${this._search}
                .allowPatterns=${this.allowPatterns}
                @filter-list-search-changed=${this._searchChanged}
                @filter-list-value-changed=${this._valueChanged}
              ></ha-filter-list>
            </div>`
          : nothing
      }
    `;
  }

  private _domains = memoizeOne(
    (
      states: ContextType<typeof statesContext>,
      localize: LocalizeFunc,
      language: string | undefined
    ): FilterListItem[] => {
      const domains = new Set<string>();
      Object.keys(states).forEach((entityId) => {
        domains.add(computeDomain(entityId));
      });

      return Array.from(domains.values())
        .map((domain) => ({
          value: domain,
          label: domainToName(localize, domain),
          keywords: [domain],
          icon: html`<ha-domain-icon
            slot="start"
            .domain=${domain}
            brand-fallback
          ></ha-domain-icon>`,
        }))
        .sort((a, b) => stringCompare(a.label, b.label, language));
    }
  );

  private _expandedChanged(ev) {
    this.expanded = ev.detail.expanded;
  }

  private _searchChanged(ev: HASSDomEvent<{ search: string }>) {
    this._search = ev.detail.search;
  }

  private _valueChanged(ev: HASSDomEvent<{ value: ListFilterValue }>) {
    const value = ev.detail.value;
    this.value = this.allowPatterns ? value : (value.ids ?? []);

    fireEvent(this, "data-table-filter-changed", {
      value: hasFilterSelection(value)
        ? this.allowPatterns
          ? value
          : value.ids
        : undefined,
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
          margin-inline-end: initial;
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
    "ha-filter-domains": HaFilterDomains;
  }
}
