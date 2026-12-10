import "@home-assistant/webawesome/dist/components/divider/divider";
import "@home-assistant/webawesome/dist/components/tree-item/tree-item";
import type WaTreeItem from "@home-assistant/webawesome/dist/components/tree-item/tree-item";
import "@home-assistant/webawesome/dist/components/tree/tree";
import type { WaSelectionChangeEvent } from "@home-assistant/webawesome/dist/events/selection-change";
import type { ContextType } from "@lit/context";
import {
  mdiCheckDecagram,
  mdiRadar,
  mdiStar,
  mdiViewGridOutline,
} from "@mdi/js";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { live } from "lit/directives/live";
import { consume } from "../../../common/decorators/consume";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomTargetEvent,
} from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeKeys } from "../../../common/translations/localize";
import "../../../components/ha-domain-icon";
import "../../../components/ha-icon";
import "../../../components/ha-icon-next";
import "../../../components/ha-label";
import "../../../components/ha-section-title";
import "../../../components/ha-svg-icon";
import type { HaListItemButton } from "../../../components/item/ha-list-item-button";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import { internationalizationContext } from "../../../data/context";
import type { IntegrationCategoryIcons } from "../../../data/icons";
import { integrationCategoryIcon } from "../../../data/integration_category";
import type { IntegrationCollection } from "../../../data/integration_collections";
import type {
  BrowseBrand,
  BrowseBy,
  BrowseView,
  IntegrationCategory,
} from "./add-integration-list";

/**
 * @element ha-integration-browse-pane
 *
 * @summary The browse pane of the add integration dialog: discovered devices,
 * protocols to add a device with, and the brands or categories to browse.
 *
 * @fires browse-view-picked - A collection, brand, category, all integrations
 * or the discovered devices were picked.
 * @fires protocol-picked - A protocol to add a device with was picked.
 * @fires category-expanded - A category in the tree was expanded or collapsed.
 */
const COLLECTIONS: { collection: IntegrationCollection; icon: string }[] = [
  { collection: "featured", icon: mdiStar },
  { collection: "works_with", icon: mdiCheckDecagram },
];

@customElement("ha-integration-browse-pane")
export class HaIntegrationBrowsePane extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public browseBy: BrowseBy = "brand";

  @property({ attribute: false }) public brands: BrowseBrand[] = [];

  @property({ attribute: false }) public categories: IntegrationCategory[] = [];

  @property({ attribute: false }) public counts = new Map<string, number>();

  @property({ attribute: false })
  public categoryIcons?: IntegrationCategoryIcons;

  @property({ attribute: false }) public discoveredCount = 0;

  @property({ attribute: false }) public protocols: string[] = [];

  @property({ attribute: false }) public collection?: IntegrationCollection;

  @property({ attribute: false }) public brand?: string;

  @property({ attribute: false }) public category?: string;

  @property({ attribute: false }) public subcategory?: string;

  @property({ attribute: false }) public discovered = false;

  @property({ attribute: false }) public expanded: ReadonlySet<string> =
    new Set();

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @query(".selected, wa-tree-item[selected]")
  private _selectedRow?: HTMLElement;

  /** Focuses the selected row. Resolves `false` when none is shown. */
  public async focusSelected(): Promise<boolean> {
    await this.updateComplete;
    this._selectedRow?.focus();
    return !!this._selectedRow;
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (
      !this.narrow &&
      (changedProps.has("brand") ||
        changedProps.has("category") ||
        changedProps.has("subcategory"))
    ) {
      // Picked by searching, it can be far down the pane
      requestAnimationFrame(() => {
        const row = this._selectedRow;
        if (!row) {
          return;
        }
        const rowRect = row.getBoundingClientRect();
        const paneRect = this.getBoundingClientRect();
        if (rowRect.top < paneRect.top || rowRect.bottom > paneRect.bottom) {
          row.scrollIntoView({ block: "center" });
        }
      });
    }
  }

  protected render() {
    const discoveredRow = this.discoveredCount
      ? html`<ha-list-item-button
          class=${classMap({ selected: this.discovered })}
          @click=${this._discoveredPicked}
        >
          <ha-svg-icon slot="start" .path=${mdiRadar}></ha-svg-icon>
          <span slot="headline">
            ${this._i18n.localize("ui.panel.config.integrations.discovered")}
          </span>
          <ha-label slot="end" dense>${this.discoveredCount}</ha-label>
          ${this.narrow ? html`<ha-icon-next slot="end"></ha-icon-next>` : nothing}
        </ha-list-item-button>`
      : nothing;
    const protocolRows = this.protocols.map(
      (domain) => html`
        <ha-list-item-button .protocol=${domain} @click=${this._protocolPicked}>
          <ha-domain-icon
            slot="start"
            brand-fallback
            .domain=${domain}
          ></ha-domain-icon>
          <span slot="headline">
            ${this._i18n.localize(
              `ui.panel.config.integrations.add_${domain}_device` as LocalizeKeys
            )}
          </span>
          <ha-icon-next slot="end"></ha-icon-next>
        </ha-list-item-button>
      `
    );

    return html`
      ${
        this.discoveredCount || this.protocols.length
          ? html`<ha-section-title>
                ${this._i18n.localize("ui.panel.config.integrations.add_a_device")}
              </ha-section-title>
              <ha-list-base>${discoveredRow}${protocolRows}</ha-list-base>`
          : nothing
      }
      <ha-section-title>
        ${this._i18n.localize("ui.panel.config.integrations.browse")}
      </ha-section-title>
      <ha-list-base>
        ${COLLECTIONS.map(
          ({ collection, icon }) =>
            html`<ha-list-item-button
              class=${classMap({
                selected: !this.discovered && this.collection === collection,
              })}
              .collection=${collection}
              @click=${this._viewPicked}
            >
              <ha-svg-icon slot="start" .path=${icon}></ha-svg-icon>
              <span slot="headline">
                ${this._i18n.localize(
                  `ui.panel.config.integrations.${collection}`
                )}
              </span>
              ${this.narrow ? html`<ha-icon-next slot="end"></ha-icon-next>` : nothing}
            </ha-list-item-button>`
        )}
      </ha-list-base>
      ${
        this.browseBy === "brand"
          ? this._renderBrandList()
          : this.narrow
            ? this._renderCategoryList()
            : this._renderCategoryTree()
      }
    `;
  }

  private _renderBrandList() {
    const browsing = !this.discovered && !this.collection;
    return html`<ha-list-base
      aria-label=${this._i18n.localize("ui.panel.config.integrations.browse")}
    >
      <ha-list-item-button
        class=${classMap({ selected: browsing && !this.brand })}
        @click=${this._viewPicked}
      >
        <ha-svg-icon slot="start" .path=${mdiViewGridOutline}></ha-svg-icon>
        <span slot="headline">
          ${this._i18n.localize("ui.panel.config.integrations.all_brands")}
        </span>
        ${this.narrow ? html`<ha-icon-next slot="end"></ha-icon-next>` : nothing}
      </ha-list-item-button>
      <wa-divider></wa-divider>
      ${this.brands.map(
        ({ item, count }) =>
          html`<ha-list-item-button
            class=${classMap({ selected: browsing && item.domain === this.brand })}
            .brand=${item.domain}
            @click=${this._viewPicked}
          >
            <ha-domain-icon
              slot="start"
              brand-fallback
              .domain=${item.domain}
            ></ha-domain-icon>
            <span slot="headline">${item.name}</span>
            <span slot="end" class="count">${count}</span>
            ${this.narrow ? html`<ha-icon-next slot="end"></ha-icon-next>` : nothing}
          </ha-list-item-button>`
      )}
    </ha-list-base>`;
  }

  private _renderCategoryList() {
    return html`<ha-list-base
      aria-label=${this._i18n.localize("ui.panel.config.integrations.browse")}
    >
      <ha-list-item-button
        class=${classMap({ selected: this._browsingAll() })}
        @click=${this._viewPicked}
      >
        <ha-svg-icon slot="start" .path=${mdiViewGridOutline}></ha-svg-icon>
        <span slot="headline">
          ${this._i18n.localize("ui.panel.config.integrations.all_integrations")}
        </span>
        <ha-icon-next slot="end"></ha-icon-next>
      </ha-list-item-button>
      <wa-divider></wa-divider>
      ${this.categories.map(
        (category) =>
          html`<ha-list-item-button
            class=${classMap({ selected: this._isCurrent(category.slug) })}
            .category=${category.slug}
            @click=${this._viewPicked}
          >
            ${this._renderIcon(category.slug, "start")}
            <span slot="headline">${category.name}</span>
            <span slot="end" class="count">
              ${this.counts.get(category.slug) || 0}
            </span>
            <ha-icon-next slot="end"></ha-icon-next>
          </ha-list-item-button>`
      )}
    </ha-list-base>`;
  }

  private _renderCategoryTree() {
    return html`<ha-list-base>
        <ha-list-item-button
          class=${classMap({ selected: this._browsingAll() })}
          @click=${this._viewPicked}
        >
          <ha-svg-icon slot="start" .path=${mdiViewGridOutline}></ha-svg-icon>
          <span slot="headline">
            ${this._i18n.localize("ui.panel.config.integrations.all_integrations")}
          </span>
        </ha-list-item-button>
      </ha-list-base>
      <wa-divider></wa-divider>
      <wa-tree
        aria-label=${this._i18n.localize("ui.panel.config.integrations.browse")}
        @wa-selection-change=${this._treeSelectionChanged}
        @wa-expand=${this._treeExpandChanged}
        @wa-collapse=${this._treeExpandChanged}
      >
        ${this.categories.map((category) => {
          const current = this._isCurrent(category.slug);
          return html`<wa-tree-item
            .category=${category.slug}
            .selected=${live(current && !this.subcategory)}
            .expanded=${live(this.expanded.has(category.slug))}
          >
            ${this._renderIcon(category.slug)}
            <span class="name">${category.name}</span>
            <span class="count">${this.counts.get(category.slug) || 0}</span>
            ${category.subcategories.map((subcategory) => {
              const slug = `${category.slug}.${subcategory.slug}`;
              return html`<wa-tree-item
                .category=${category.slug}
                .subcategory=${subcategory.slug}
                .selected=${live(current && subcategory.slug === this.subcategory)}
              >
                ${this._renderIcon(slug)}
                <span class="name">${subcategory.name}</span>
                <span class="count">${this.counts.get(slug) || 0}</span>
              </wa-tree-item>`;
            })}
          </wa-tree-item>`;
        })}
      </wa-tree>`;
  }

  private _renderIcon(slug: string, slot?: string) {
    const icon = integrationCategoryIcon(this.categoryIcons, slug);
    return icon
      ? html`<ha-icon slot=${ifDefined(slot)} .icon=${icon}></ha-icon>`
      : nothing;
  }

  private _browsingAll() {
    return (
      !this.discovered && !this.collection && !this.category && !this.brand
    );
  }

  private _isCurrent(slug: string) {
    return (
      !this.discovered &&
      !this.collection &&
      !this.brand &&
      slug === this.category
    );
  }

  private _viewPicked(
    ev: HASSDomCurrentTargetEvent<HaListItemButton & BrowseView>
  ) {
    const { collection, brand, category } = ev.currentTarget;
    fireEvent(this, "browse-view-picked", { collection, brand, category });
  }

  private _discoveredPicked() {
    fireEvent(this, "browse-view-picked", { discovered: true });
  }

  private _protocolPicked(
    ev: HASSDomCurrentTargetEvent<HaListItemButton & { protocol: string }>
  ) {
    fireEvent(this, "protocol-picked", { domain: ev.currentTarget.protocol });
  }

  private _treeSelectionChanged(ev: WaSelectionChangeEvent) {
    const item = ev.detail.selection[0] as
      (WaTreeItem & BrowseView) | undefined;
    if (item) {
      fireEvent(this, "browse-view-picked", {
        category: item.category,
        subcategory: item.subcategory,
      });
    }
  }

  private _treeExpandChanged(
    ev: HASSDomTargetEvent<WaTreeItem & { category: string }>
  ) {
    const { category } = ev.target;
    const open = ev.type === "wa-expand";
    if (this.expanded.has(category) !== open) {
      fireEvent(this, "category-expanded", { category, expanded: open });
    }
  }

  static styles = css`
    :host {
      display: block;
      box-sizing: border-box;
      overflow: auto;
      border-radius: var(--ha-border-radius-xl);
      border: 1px solid var(--ha-color-border-neutral-quiet);
    }
    ha-list-item-button {
      --ha-row-item-padding-block: var(--ha-space-1);
      --ha-row-item-padding-inline: var(--ha-space-3);
      --ha-row-item-min-height: var(--ha-space-10);
    }
    ha-icon-next,
    ha-list-item-button::part(start) {
      color: var(--ha-color-on-neutral-quiet);
    }
    ha-section-title {
      position: sticky;
      top: 0;
      z-index: 1;
    }
    .count {
      color: var(--ha-color-text-secondary);
      font-size: var(--ha-font-size-s);
      /* Digits have no descenders, centering the line box sets them high */
      text-box: trim-both cap alphabetic;
    }
    ha-label {
      border: none;
      --ha-label-background-color: var(--ha-color-fill-primary-normal-resting);
      --ha-label-text-color: var(--ha-color-on-primary-normal);
    }
    wa-divider {
      --spacing: var(--ha-space-2);
    }
    /* The inline icon's line box pushes it off center */
    ha-icon,
    ha-domain-icon {
      display: flex;
    }
    wa-tree {
      --wa-color-neutral-fill-quiet: var(--ha-color-fill-primary-normal-active);
    }
    wa-tree-item::part(item) {
      height: var(--ha-space-10);
      padding: var(--ha-space-1) var(--ha-space-3);
      cursor: pointer;
      border-inline-start: 0;
    }
    wa-tree-item::part(label) {
      flex: 1;
      min-width: 0;
      gap: var(--ha-space-3);
    }
    wa-tree-item::part(item):hover {
      background-color: var(--ha-color-fill-neutral-quiet-hover);
    }
    wa-tree-item[selected]::part(item):hover {
      background-color: var(--ha-color-fill-primary-normal-hover);
    }
    wa-tree-item ha-icon,
    wa-tree-item ha-svg-icon {
      color: var(--ha-color-on-neutral-quiet);
    }
    wa-tree-item[selected] > ha-icon,
    wa-tree-item[selected] > ha-svg-icon,
    wa-tree-item[selected] > .name {
      color: var(--ha-color-on-primary-normal);
    }
    wa-tree-item .name {
      flex: 1;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    :host(:not([narrow])) .selected {
      background-color: var(--ha-color-fill-primary-normal-active);
      --icon-primary-color: var(--ha-color-on-primary-normal);
    }
    :host(:not([narrow])) .selected::part(headline),
    :host(:not([narrow])) .selected::part(start) {
      color: var(--ha-color-on-primary-normal);
    }
    :host(:not([narrow])) .selected ha-label {
      --ha-label-background-color: var(--ha-color-fill-primary-loud-resting);
      --ha-label-text-color: var(--ha-color-on-primary-loud);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-integration-browse-pane": HaIntegrationBrowsePane;
  }

  interface HASSDomEvents {
    "browse-view-picked": BrowseView;
    "category-expanded": { category: string; expanded: boolean };
  }
}
