import type { ContextType } from "@lit/context";
import { mdiTextureBox } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { consume } from "../common/decorators/consume";
import { fireEvent } from "../common/dom/fire_event";
import { computeRTL } from "../common/util/compute_rtl";
import type { AreaRegistryEntry } from "../data/area/area_registry";
import {
  areasContext,
  floorsContext,
  internationalizationContext,
} from "../data/context";
import type { FloorAreasFilterValue } from "../data/data_table_filters";
import {
  floorSelection,
  toggleFloorArea,
  wildcardRegExp,
} from "../data/data_table_filters";
import { getFloorAreaIds, getFloorsWithAreas } from "../data/floor_registry";
import "./ha-floor-icon";
import "./ha-icon";
import "./ha-svg-icon";
import "./ha-tree-indicator";
import "./item/ha-list-item-base";
import "./item/ha-list-item-option";
import type { HaListItemOption } from "./item/ha-list-item-option";
import "./list/ha-list-selectable";
import type { HaListSelectable } from "./list/ha-list-selectable";

type FloorAreaType = "floors" | "areas";

/**
 * Floors with their areas as a tree of checkboxes. A ticked floor stands for
 * all its areas, also the ones added later.
 *
 * Fires `value-changed` with the new value. The checkboxes only change when
 * `value` does, so the element that uses it sets `value` from that event.
 */
@customElement("ha-floor-area-tree")
export class HaFloorAreaTree extends LitElement {
  @consume({ context: areasContext, subscribe: true })
  @state()
  private _areasReg!: ContextType<typeof areasContext>;

  @consume({ context: floorsContext, subscribe: true })
  @state()
  private _floorsReg!: ContextType<typeof floorsContext>;

  @consume({ context: internationalizationContext, subscribe: true })
  @state()
  private _i18n!: ContextType<typeof internationalizationContext>;

  @property({ attribute: false }) public value?: FloorAreasFilterValue;

  /** Adds a choice for items without an area */
  @property({ type: Boolean, attribute: "no-area" }) public noArea = false;

  /** Text below a floor or an area, like how many items it has */
  @property({ attribute: false }) public supportingText?: (
    type: FloorAreaType,
    id: string
  ) => string | undefined;

  /** Accessible name of the list */
  @property() public label?: string;

  /**
   * Only shows the floors and areas whose names contain this, ignoring case.
   * A floor whose name matches shows with all its areas.
   */
  @property() public filter = "";

  /**
   * Matches the filter as a pattern, where `*` matches anything, so the tree
   * shows the areas a typed area pattern would match. Floor names still
   * match, so a floor can be found by its name.
   */
  @property({ type: Boolean, attribute: "pattern-filter" })
  public patternFilter = false;

  protected render() {
    const { floors, unassignedAreas } = this._shownFloorsWithAreas(
      this._floorsWithAreas(this._areasReg, this._floorsReg),
      this.filter.toLowerCase(),
      this.patternFilter
    );
    const floorAreaIds = this._floorAreaIds(this._areasReg, this._floorsReg);
    const noAreaLabel = this._i18n.localize(
      "ui.components.area-picker.no_area"
    );
    const groupOtherAreas = !!floors.length && !!unassignedAreas.length;
    const rtl = computeRTL(
      this._i18n.language,
      this._i18n.translationMetadata.translations
    );
    return html`
      <ha-list-selectable
        multi
        controlled
        @ha-list-item-selected=${this._handleAdded}
        @ha-list-item-deselected=${this._handleRemoved}
        aria-label=${this.label ?? nothing}
      >
        ${
          this.noArea &&
          noAreaLabel.toLowerCase().includes(this.filter.toLowerCase())
            ? html`<ha-list-item-option
                appearance="checkbox"
                selection-position="end"
                .value=${"no_area"}
                .type=${"no_area"}
                .selected=${this.value?.no_area || false}
              >
                <span slot="headline">${noAreaLabel}</span>
              </ha-list-item-option>`
            : nothing
        }
        ${repeat(
          floors,
          (floor) => floor.floor_id,
          (floor) => {
            // All the floor's areas, not only those the filter shows
            const selection = floorSelection(
              this.value,
              floor.floor_id,
              floorAreaIds[floor.floor_id] ?? []
            );
            return html`
              <ha-list-item-option
                appearance="checkbox"
                selection-position="end"
                .value=${floor.floor_id}
                .type=${"floors"}
                .selected=${selection === "all"}
                .indeterminate=${selection === "some"}
              >
                <ha-floor-icon slot="start" .floor=${floor}></ha-floor-icon>
                <span slot="headline">${floor.name}</span>
                ${this._renderSupportingText("floors", floor.floor_id)}
              </ha-list-item-option>
              ${repeat(
                floor.areas,
                (area, index) =>
                  `${area.area_id}${index === floor.areas.length - 1 ? "___last" : ""}`,
                (area, index) =>
                  this._renderArea(
                    area,
                    rtl,
                    true,
                    index === floor.areas.length - 1
                  )
              )}
            `;
          }
        )}
        ${
          groupOtherAreas
            ? html`<ha-list-item-base role="presentation">
                <ha-svg-icon slot="start" .path=${mdiTextureBox}></ha-svg-icon>
                <span slot="headline">
                  ${this._i18n.localize("ui.panel.config.areas.picker.other_areas")}
                </span>
              </ha-list-item-base>`
            : nothing
        }
        ${repeat(
          unassignedAreas,
          (area, index) =>
            `${area.area_id}${index === unassignedAreas.length - 1 ? "___last" : ""}`,
          (area, index) =>
            this._renderArea(
              area,
              rtl,
              groupOtherAreas,
              index === unassignedAreas.length - 1
            )
        )}
      </ha-list-selectable>
    `;
  }

  private _renderArea(
    area: AreaRegistryEntry,
    rtl: boolean,
    nested: boolean,
    last: boolean
  ) {
    return html`
      <ha-list-item-option
        appearance="checkbox"
        selection-position="end"
        class=${classMap({ floor: nested, rtl })}
        .value=${area.area_id}
        .type=${"areas"}
        .selected=${
          this.value?.areas?.includes(area.area_id) ||
          (!!area.floor_id && !!this.value?.floors?.includes(area.floor_id))
        }
      >
        ${
          nested
            ? html`<ha-tree-indicator
                slot="start"
                .end=${last}
              ></ha-tree-indicator>`
            : nothing
        }
        ${
          area.icon
            ? html`<ha-icon slot="start" .icon=${area.icon}></ha-icon>`
            : html`<ha-svg-icon
                slot="start"
                .path=${mdiTextureBox}
              ></ha-svg-icon>`
        }
        <span slot="headline">${area.name}</span>
        ${this._renderSupportingText("areas", area.area_id)}
      </ha-list-item-option>
    `;
  }

  private _renderSupportingText(type: FloorAreaType, id: string) {
    const text = this.supportingText?.(type, id);
    return text ? html`<span slot="supporting-text">${text}</span>` : nothing;
  }

  private _handleAdded(ev: CustomEvent<number>) {
    this._handleToggled(ev, true);
  }

  private _handleRemoved(ev: CustomEvent<number>) {
    this._handleToggled(ev, false);
  }

  private _handleToggled(ev: CustomEvent<number>, selected: boolean) {
    const item = (ev.currentTarget as HaListSelectable).items[ev.detail] as
      | (HaListItemOption & { type: FloorAreaType | "no_area"; value: string })
      | undefined;
    if (!item) {
      return;
    }
    const value =
      item.type === "no_area"
        ? { ...this.value, no_area: selected }
        : toggleFloorArea(
            this.value,
            this._floorAreaIds(this._areasReg, this._floorsReg),
            item.type,
            item.value,
            selected
          );
    fireEvent(this, "value-changed", { value });
  }

  private _floorsWithAreas = memoizeOne(
    (
      areaReg: ContextType<typeof areasContext>,
      floorReg: ContextType<typeof floorsContext>
    ) => getFloorsWithAreas(Object.values(areaReg), Object.values(floorReg))
  );

  // A floor whose name matches keeps all its areas
  private _shownFloorsWithAreas = memoizeOne(
    (
      floorsWithAreas: ReturnType<typeof getFloorsWithAreas>,
      filter: string,
      patternFilter: boolean
    ) => {
      if (!filter) {
        return floorsWithAreas;
      }

      const regExp = patternFilter ? wildcardRegExp(filter.trim()) : undefined;

      const matches = (name: string) =>
        regExp ? regExp.test(name) : name.toLowerCase().includes(filter);

      return {
        floors: floorsWithAreas.floors
          .map((floor) =>
            matches(floor.name)
              ? floor
              : {
                  ...floor,
                  areas: floor.areas.filter((area) => matches(area.name)),
                }
          )
          .filter((floor) => matches(floor.name) || floor.areas.length),
        unassignedAreas: floorsWithAreas.unassignedAreas.filter((area) =>
          matches(area.name)
        ),
      };
    }
  );

  private _floorAreaIds = memoizeOne(
    (
      areaReg: ContextType<typeof areasContext>,
      floorReg: ContextType<typeof floorsContext>
    ) => getFloorAreaIds(Object.values(areaReg), Object.values(floorReg))
  );

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    /* Only the list's own container scrolls, not the list as well */
    ha-list-selectable {
      display: flex;
      flex: 1;
      min-height: 0;
    }
    ha-list-selectable::part(base) {
      flex: 1;
      min-height: 0;
    }
    .floor::part(base) {
      padding-inline-start: 48px;
      padding-inline-end: 16px;
    }
    ha-tree-indicator {
      width: 56px;
      position: absolute;
      top: 0px;
      left: 0px;
    }
    .rtl ha-tree-indicator {
      right: 0px;
      left: initial;
      transform: scaleX(-1);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-floor-area-tree": HaFloorAreaTree;
  }
}
