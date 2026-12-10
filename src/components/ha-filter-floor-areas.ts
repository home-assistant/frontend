import type { ContextType } from "@lit/context";
import { mdiFilterVariantRemove } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { createRef, ref } from "lit/directives/ref";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { arrayWith, arrayWithout } from "../common/array/array-with";
import { consume } from "../common/decorators/consume";
import { transform } from "../common/decorators/transform";
import { getDeviceAreaId } from "../common/entity/context/get_device_context";
import {
  FILTER_SEARCH_MIN_OPTIONS,
  FilterPanelController,
  filterPanelStyles,
} from "../common/controllers/filter-panel-controller";
import type { HASSDomCurrentTargetEvent } from "../common/dom/fire_event";
import { fireEvent } from "../common/dom/fire_event";
import { deepEqual } from "../common/util/deep-equal";
import type { FloorAreasFilterValue } from "../data/data_table_filters";
import { floorAreaLookups } from "../data/data_table_filters";
import {
  apiContext,
  areasContext,
  devicesContext,
  floorsContext,
  fullEntitiesContext,
  internationalizationContext,
  statesContext,
} from "../data/context";
import { getFloorAreaIds } from "../data/floor_registry";
import type { RelatedResult } from "../data/search";
import { findRelated } from "../data/search";
import "./ha-expansion-panel";
import "./ha-floor-area-tree";
import "./ha-icon-button";
import "./item/ha-list-item-option";
import type { HaListBase } from "./list/ha-list-base";
import "./list/ha-list-selectable";
import "./input/ha-input-search";
import type { HaInputSearch } from "./input/ha-input-search";

@customElement("ha-filter-floor-areas")
export class HaFilterFloorAreas extends LitElement {
  @consume({ context: areasContext, subscribe: true })
  @state()
  private _areasReg!: ContextType<typeof areasContext>;

  @consume({ context: floorsContext, subscribe: true })
  @state()
  private _floorsReg!: ContextType<typeof floorsContext>;

  @consume({ context: internationalizationContext, subscribe: true })
  @state()
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: devicesContext, subscribe: true })
  @state()
  private _devices!: ContextType<typeof devicesContext>;

  @consume({ context: fullEntitiesContext, subscribe: true })
  @state()
  private _entities?: ContextType<typeof fullEntitiesContext>;

  // Only a state being added or removed can change the state-only entities,
  // so plain state updates keep the previous set and don't rerender
  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<ContextType<typeof statesContext>, Set<string>>({
    transformer: function (this: HaFilterFloorAreas, states) {
      const ids = new Set(Object.keys(states));
      return deepEqual(ids, this._stateIds) ? this._stateIds : ids;
    },
  })
  private _stateIds?: Set<string>;

  @property({ attribute: false }) public value?: FloorAreasFilterValue;

  @property() public type?: keyof RelatedResult;

  @property({ type: Boolean, attribute: "include-disabled-entities" })
  public includeDisabledEntities = false;

  /** The page matches the items itself, so no lookup is made for them */
  @property({ type: Boolean, attribute: "no-lookup" }) public noLookup = false;

  /**
   * Lets the search text be picked as a pattern the page matches area names
   * against, where `*` matches anything. Only with `no-lookup`
   */
  @property({ type: Boolean, attribute: "allow-patterns" })
  public allowPatterns = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, reflect: true }) public expanded = false;

  @state() private _filter = "";

  @query("ha-list-selectable") private _patternList?: HaListBase;

  @query("ha-input-search") private _searchInput?: HaInputSearch;

  // The pattern row to focus once the value changes, as the focused match or
  // pattern row is removed: the new pattern's row, or else the row that takes
  // the removed one's place
  private _refocus?: { text?: string; index: number };

  private _content = createRef<HTMLElement>();

  private _panel = new FilterPanelController(this, this._content);

  private _relatedRequestId = 0;

  public connectedCallback() {
    super.connectedCallback();
    // The config pages are cached, so an item may have been edited while this
    // filter was not on screen
    if (
      this.hasUpdated &&
      this.value &&
      (this.value.areas?.length ||
        this.value.floors?.length ||
        this.value.no_area)
    ) {
      this._findRelated();
    }
  }

  public willUpdate(properties: PropertyValues) {
    super.willUpdate(properties);

    if (
      (properties.has("value") &&
        !deepEqual(this.value, properties.get("value"))) ||
      // Items without an area are worked out from the registries
      (this.value?.no_area &&
        (properties.has("_devices") ||
          properties.has("_entities") ||
          (this.type !== "device" && properties.has("_stateIds")))) ||
      // Whether a floor is picked whole depends on which areas it has
      ((!!this.value?.floors?.length || !!this.value?.areas?.length) &&
        (properties.has("_areasReg") || properties.has("_floorsReg")))
    ) {
      this._findRelated();
    }
  }

  protected updated(properties: PropertyValues) {
    super.updated(properties);

    if (properties.has("value") && this._refocus) {
      this._focusPatternRow(this._refocus);
      this._refocus = undefined;
    }
  }

  private async _focusPatternRow(target: { text?: string; index: number }) {
    await this._patternList?.updateComplete;
    // Focus moved on, like to the search, so leave it there
    if (this.shadowRoot?.activeElement) {
      return;
    }
    const rows = this._patternRows();
    const byText = target.text
      ? rows.findIndex((row) => !row.match && row.text === target.text)
      : -1;
    const index =
      byText !== -1 ? byText : Math.min(target.index, rows.length - 1);
    if (this._patternList && index >= 0) {
      this._patternList.focusItemAtIndex(index);
    } else {
      this._searchInput?.focus();
    }
  }

  protected render() {
    const count =
      (this.value?.areas?.length || 0) +
      (this.value?.floors?.length || 0) +
      (this.value?.no_area ? 1 : 0) +
      (this.value?.patterns?.length || 0);

    return html`
      <ha-expansion-panel
        left-chevron
        .expanded=${this.expanded}
        @expanded-changed=${this._expandedChanged}
      >
        <div slot="header" class="header">
          ${this._i18n.localize("ui.panel.config.areas.caption")}
          ${
            count
              ? html`<div class="badge">${count}</div>
                  <ha-icon-button
                    .path=${mdiFilterVariantRemove}
                    .label=${this._i18n.localize(
                      "ui.components.subpage-data-table.clear_filter"
                    )}
                    @click=${this._clearFilter}
                    @keydown=${this._handleClearFilterKeydown}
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
                  this._filter ||
                  this.allowPatterns ||
                  Object.keys(this._floorsReg).length +
                    Object.keys(this._areasReg).length >
                    FILTER_SEARCH_MIN_OPTIONS
                    ? html`<ha-input-search
                        appearance="outlined"
                        .value=${this._filter}
                        @input=${this._handleSearchChange}
                      ></ha-input-search>`
                    : nothing
                }
                ${this.allowPatterns ? this._renderPatterns() : nothing}
                <ha-floor-area-tree
                  no-area
                  .value=${this.value}
                  .filter=${this._filter}
                  .label=${this._i18n.localize("ui.panel.config.areas.caption")}
                  @value-changed=${this._treeChanged}
                ></ha-floor-area-tree>
              </div>
            `
          : nothing
      }
    `;
  }

  // The same helper, match option and pattern options as ha-filter-list
  private _renderPatterns() {
    const rows = this._patternRows();

    return html`<p class="helper">
        ${this._i18n.localize("ui.components.subpage-data-table.pattern_helper")}
      </p>
      ${
        rows.length
          ? html`<ha-list-selectable
              multi
              aria-label=${this._i18n.localize("ui.panel.config.areas.caption")}
              @ha-list-item-selected=${this._patternToggled}
              @ha-list-item-deselected=${this._patternToggled}
            >
              ${repeat(
                rows,
                (row) => (row.match ? "match" : `pattern:${row.text}`),
                (row) =>
                  html`<ha-list-item-option
                    appearance="checkbox"
                    selection-position="end"
                    .value=${row.text}
                    .selected=${!row.match}
                  >
                    <span slot="headline"
                      >${
                        row.match
                          ? this._i18n.localize(
                              "ui.components.subpage-data-table.match_pattern",
                              { pattern: row.text }
                            )
                          : row.text
                      }</span
                    >
                  </ha-list-item-option>`
              )}
            </ha-list-selectable>`
          : nothing
      }`;
  }

  private _patternRows(): { text: string; match: boolean }[] {
    const text = this._filter.trim();
    const patterns = this.value?.patterns ?? [];

    return [
      ...(text && !patterns.includes(text) ? [{ text, match: true }] : []),
      ...patterns.map((pattern) => ({ text: pattern, match: false })),
    ];
  }

  private _patternToggled(ev: CustomEvent<number>) {
    const row = this._patternRows()[ev.detail];

    if (!row) {
      return;
    }

    const value = this.value ?? {};

    if (
      (!row.match || ev.type === "ha-list-item-selected") &&
      this._patternList?.matches(":focus-within")
    ) {
      this._refocus = {
        text: row.match ? row.text : undefined,
        index: ev.detail,
      };
    }

    if (row.match) {
      if (ev.type !== "ha-list-item-selected") {
        return;
      }

      this.value = { ...value, patterns: arrayWith(value.patterns, row.text) };
      this._filter = "";

      return;
    }

    this.value = { ...value, patterns: arrayWithout(value.patterns, row.text) };
  }

  private _treeChanged(ev: CustomEvent<{ value: FloorAreasFilterValue }>) {
    this.value = ev.detail.value;
  }

  private _handleSearchChange(ev: HASSDomCurrentTargetEvent<HaInputSearch>) {
    this._filter = ev.currentTarget.value ?? "";
  }

  private _floorAreaIds = memoizeOne(
    (
      areaReg: ContextType<typeof areasContext>,
      floorReg: ContextType<typeof floorsContext>
    ) => getFloorAreaIds(Object.values(areaReg), Object.values(floorReg))
  );

  private _expandedChanged(ev) {
    this.expanded = ev.detail.expanded;
  }

  private async _findRelated() {
    const requestId = ++this._relatedRequestId;

    if (
      !this.value ||
      (!this.value.areas?.length &&
        !this.value.floors?.length &&
        !this.value.no_area &&
        !this.value.patterns?.length)
    ) {
      this.value = {};
      fireEvent(this, "data-table-filter-changed", {
        value: {},
        items: undefined,
      });
      return;
    }

    if (this.noLookup) {
      fireEvent(this, "data-table-filter-changed", {
        value: this.value,
        items: undefined,
      });
      return;
    }

    const type = this.type;
    const value = this.value;
    const lookups = floorAreaLookups(
      value,
      this._floorAreaIds(this._areasReg, this._floorsReg)
    );
    const search = (itemType: "area" | "floor", ids: string[]) =>
      Promise.all(
        ids.map(
          async (id) =>
            (
              await findRelated(
                this._api,
                itemType,
                id,
                this.includeDisabledEntities
              )
            )[type!] ?? []
        )
      );
    const [areas, floors] = type
      ? await Promise.all([
          search("area", lookups.areas),
          search("floor", lookups.floors),
        ])
      : [[], []];

    // The value changed while this lookup ran
    if (requestId !== this._relatedRequestId) {
      return;
    }

    const items = new Set<string>([
      ...(value.no_area ? this._itemsWithoutArea() : []),
      ...areas.flat(),
      ...floors.flat(),
    ]);

    fireEvent(this, "data-table-filter-changed", {
      value: this.value,
      items: this.type ? items : undefined,
    });
  }

  private _itemsWithoutArea(): string[] {
    if (this.type === "device") {
      return Object.values(this._devices)
        .filter((device) => !getDeviceAreaId(device, this._devices))
        .map((device) => device.id);
    }
    // Matches the area column of each table: the entities and helpers tables
    // give an entity without its own area the area of its device, the
    // automations, scripts and scenes tables only show the entity's own area
    const useDeviceArea = this.type === "entity";
    const entities = this._entities || [];
    const items = entities
      .filter(
        (entity) =>
          (this.includeDisabledEntities || !entity.disabled_by) &&
          !entity.area_id &&
          !(
            useDeviceArea &&
            entity.device_id &&
            this._devices[entity.device_id]?.area_id
          )
      )
      .map((entity) => entity.entity_id);
    // Entities without a registry entry can't have an area
    const registered = new Set(entities.map((entity) => entity.entity_id));
    for (const entityId of this._stateIds || []) {
      if (!registered.has(entityId)) {
        items.push(entityId);
      }
    }
    return items;
  }

  private _handleClearFilterKeydown(ev: KeyboardEvent) {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.stopPropagation();
      this._clearFilter(ev);
    }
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
        ha-floor-area-tree {
          flex: 1;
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
        .subdir {
          margin-inline-end: 8px;
          opacity: 0.6;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-filter-floor-areas": HaFilterFloorAreas;
  }
  interface HASSDomEvents {
    "data-table-filter-changed": { value: any; items: Set<string> | undefined };
  }
}
