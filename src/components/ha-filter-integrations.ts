import type { ContextType } from "@lit/context";
import { mdiFilterVariantRemove } from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { createRef, ref } from "lit/directives/ref";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../common/decorators/consume";
import {
  FilterPanelController,
  filterPanelStyles,
} from "../common/controllers/filter-panel-controller";
import type { HASSDomEvent } from "../common/dom/fire_event";
import { fireEvent } from "../common/dom/fire_event";
import { stringCompare } from "../common/string/compare";
import type { LocalizeFunc } from "../common/translations/localize";
import { internationalizationContext, manifestsContext } from "../data/context";
import type { ListFilterValue } from "../data/data_table_filters";
import {
  hasFilterSelection,
  listFilterCount,
  listFilterValue,
} from "../data/data_table_filters";
import type { IntegrationManifest } from "../data/integration";
import { domainToName } from "../data/integration";
import "./ha-domain-icon";
import "./ha-expansion-panel";
import "./ha-badge";
import "./ha-filter-list";
import type { FilterListItem } from "./ha-filter-list";
import "./ha-svg-icon";
import "./ha-tooltip";

const isListed = (manifest: IntegrationManifest) =>
  !manifest.integration_type ||
  !["entity", "system", "hardware"].includes(manifest.integration_type);

export interface IntegrationFilterCount {
  key: string;
  path: string;
  count: number;
  label: string;
  color?: string;
}

@customElement("ha-filter-integrations")
export class HaFilterIntegrations extends LitElement {
  // A plain list of domains is sent while patterns are off
  @property({ attribute: false }) public value?: string[] | ListFilterValue;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, reflect: true }) public expanded = false;

  /** Lets free text be picked too, which sends a list filter value */
  @property({ type: Boolean, attribute: "allow-patterns" })
  public allowPatterns = false;

  /** Counts to show beside each integration, by domain. */
  @property({ attribute: false }) public counts?: Record<
    string,
    IntegrationFilterCount[]
  >;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: manifestsContext, subscribe: true })
  @state()
  private _manifests?: ContextType<typeof manifestsContext>;

  private _manifestList = memoizeOne(
    (manifests: ContextType<typeof manifestsContext>) =>
      Object.values(manifests)
  );

  @state() private _search = "";

  private _content = createRef<HTMLElement>();

  private _panel = new FilterPanelController(this, this._content);

  protected render() {
    const manifests = this._manifests
      ? this._manifestList(this._manifests)
      : undefined;

    const count = listFilterCount(listFilterValue(this.value));

    return html`
      <ha-expansion-panel
        left-chevron
        .expanded=${this.expanded}
        @expanded-changed=${this._expandedChanged}
      >
        <div slot="header" class="header">
          ${this._i18n.localize("ui.panel.config.integrations.caption")}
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
              ${
                manifests
                  ? html`<ha-filter-list
                      .items=${this._integrations(
                        this._i18n.localize,
                        manifests,
                        this._i18n.locale.language,
                        this.counts
                      )}
                      .value=${listFilterValue(this.value)}
                      .label=${this._i18n.localize(
                        "ui.panel.config.integrations.caption"
                      )}
                      .search=${this._search}
                      .allowPatterns=${this.allowPatterns}
                      @filter-list-search-changed=${this._searchChanged}
                      @filter-list-value-changed=${this._valueChanged}
                    ></ha-filter-list>`
                  : nothing
              }
            </div>`
          : nothing
      }
    `;
  }

  private _renderCounts(
    domain: string,
    allCounts: Record<string, IntegrationFilterCount[]> | undefined
  ): TemplateResult | undefined {
    const counts = allCounts?.[domain];

    if (!counts?.length) {
      return undefined;
    }

    return html`<span
      slot="supporting-text"
      style=${styleMap({
        display: "flex",
        "flex-wrap": "wrap",
        gap: "var(--ha-space-1)",
        "margin-top": "var(--ha-space-1)",
        "--ha-badge-size": "22px",
        "--ha-badge-icon-size": "14px",
        "--ha-badge-font-size": "var(--ha-font-size-xs)",
      })}
    >
      ${counts.map(
        (item) =>
          html`<ha-badge
              id="count-${domain}-${item.key}"
              role="img"
              aria-label=${item.label}
              style=${styleMap({ "--badge-color": item.color })}
            >
              <ha-svg-icon slot="icon" .path=${item.path}></ha-svg-icon>
              ${item.count}
            </ha-badge>
            <ha-tooltip for="count-${domain}-${item.key}">
              ${item.label}
            </ha-tooltip>`
      )}
    </span>`;
  }

  private _expandedChanged(ev) {
    this.expanded = ev.detail.expanded;
  }

  protected firstUpdated() {
    this._i18n.loadBackendTranslation("title");
  }

  private _integrations = memoizeOne(
    (
      localize: LocalizeFunc,
      manifest: IntegrationManifest[],
      language: string,
      counts: Record<string, IntegrationFilterCount[]> | undefined
    ): FilterListItem[] =>
      manifest
        .filter(isListed)
        .map((mnfst) => ({
          value: mnfst.domain,
          label: domainToName(localize, mnfst.domain, mnfst),
          keywords: [mnfst.domain],
          icon: html`<ha-domain-icon
            slot="start"
            .domain=${mnfst.domain}
            brand-fallback
          ></ha-domain-icon>`,
          supporting: this._renderCounts(mnfst.domain, counts),
        }))
        .sort((a, b) => stringCompare(a.label, b.label, language))
  );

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
    "ha-filter-integrations": HaFilterIntegrations;
  }
}
