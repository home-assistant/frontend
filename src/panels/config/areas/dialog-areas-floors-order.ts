import { mdiDragHorizontalVariant, mdiTextureBox } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { repeat } from "lit/directives/repeat";
import {
  type AreasFloorHierarchy,
  getAreasFloorHierarchy,
  getAreasOrder,
  getFloorOrder,
} from "../../../common/areas/areas-floor-hierarchy";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-button";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-floor-icon";
import "../../../components/ha-icon";
import "../../../components/ha-sortable";
import "../../../components/ha-svg-icon";
import "../../../components/ha-dialog";
import "../../../components/item/ha-list-item-base";
import "../../../components/list/ha-list-base";
import type { AreaRegistryEntry } from "../../../data/area/area_registry";
import {
  reorderAreaRegistryEntries,
  updateAreaRegistryEntry,
} from "../../../data/area/area_registry";
import { apiContext, areasContext, floorsContext } from "../../../data/context";
import { reorderFloorRegistryEntries } from "../../../data/floor_registry";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../resources/styles";
import { showToast } from "../../../util/toast";
import type { AreasFloorsOrderDialogParams } from "./show-dialog-areas-floors-order";

const UNASSIGNED_FLOOR = "__unassigned__";

interface FloorChange {
  areaId: string;
  floorId: string | null;
}

interface OrderState {
  floors: { id: string; areas: string[] }[];
  areas: string[];
}

@customElement("dialog-areas-floors-order")
class DialogAreasFloorsOrder extends DirtyStateProviderMixin<OrderState>()(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @state()
  @consume({ context: floorsContext, subscribe: true })
  private _floors!: ContextType<typeof floorsContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _open = false;

  @state() private _hierarchy?: AreasFloorHierarchy;

  @state() private _saving = false;

  public async showDialog(
    _params: AreasFloorsOrderDialogParams
  ): Promise<void> {
    this._open = true;
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (this._open && !this._hierarchy && this._areas && this._floors) {
      this._computeHierarchy();
    }
  }

  private _computeHierarchy(): void {
    this._hierarchy = getAreasFloorHierarchy(
      Object.values(this._floors),
      Object.values(this._areas)
    );
    this._initDirtyTracking({ type: "deep" }, this._currentOrder());
  }

  private _currentOrder(): OrderState {
    if (!this._hierarchy) {
      return { floors: [], areas: [] };
    }
    return {
      floors: this._hierarchy.floors.map((floor) => ({
        id: floor.id,
        areas: [...floor.areas],
      })),
      areas: [...this._hierarchy.areas],
    };
  }

  public closeDialog(): void {
    this._saving = false;
    this._open = false;
  }

  private _dialogClosed(): void {
    this._open = false;
    this._hierarchy = undefined;
    this._saving = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._hierarchy) {
      return nothing;
    }

    const hasFloors = this._hierarchy.floors.length > 0;
    const dialogTitle = this._localize(
      hasFloors
        ? "ui.panel.config.areas.dialog.reorder_floors_areas_title"
        : "ui.panel.config.areas.dialog.reorder_areas_title"
    );

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${dialogTitle}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        <div class="content">
          <ha-sortable
            handle-selector=".floor-handle"
            draggable-selector=".floor"
            @item-moved=${this._floorMoved}
            invert-swap
          >
            <div class="floors">
              ${repeat(
                this._hierarchy.floors,
                (floor) => floor.id,
                (floor) => this._renderFloor(floor)
              )}
            </div>
          </ha-sortable>
          ${this._renderUnassignedAreas()}
        </div>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            @click=${this.closeDialog}
            appearance="plain"
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            @click=${this._save}
            .disabled=${this._saving || !this.isDirtyState}
          >
            ${this._localize("ui.common.save")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _renderFloor(floor: { id: string; areas: string[] }) {
    const floorEntry = this._floors[floor.id];
    if (!floorEntry) {
      return nothing;
    }

    return html`
      <div class="floor">
        <div class="floor-header">
          <ha-floor-icon .floor=${floorEntry}></ha-floor-icon>
          <span class="floor-name">${floorEntry.name}</span>
          <ha-svg-icon
            class="floor-handle"
            .path=${mdiDragHorizontalVariant}
          ></ha-svg-icon>
        </div>
        <ha-sortable
          handle-selector=".area-handle"
          draggable-selector="ha-list-item-base"
          @item-moved=${this._areaMoved}
          @item-added=${this._areaAdded}
          group="areas"
          .floor=${floor.id}
        >
          <ha-list-base>
            ${
              floor.areas.length > 0
                ? floor.areas.map((areaId) => this._renderArea(areaId))
                : html`<p class="empty">
                    ${this._localize(
                      "ui.panel.config.areas.dialog.empty_floor"
                    )}
                  </p>`
            }
          </ha-list-base>
        </ha-sortable>
      </div>
    `;
  }

  private _renderUnassignedAreas() {
    const hasFloors = this._hierarchy!.floors.length > 0;

    return html`
      <div class="floor unassigned">
        ${
          hasFloors
            ? html`<div class="floor-header">
                <span class="floor-name">
                  ${this._localize("ui.panel.config.areas.dialog.other_areas")}
                </span>
              </div>`
            : nothing
        }
        <ha-sortable
          handle-selector=".area-handle"
          draggable-selector="ha-list-item-base"
          @item-moved=${this._areaMoved}
          @item-added=${this._areaAdded}
          group="areas"
          .floor=${UNASSIGNED_FLOOR}
        >
          <ha-list-base>
            ${
              this._hierarchy!.areas.length > 0
                ? this._hierarchy!.areas.map((areaId) =>
                    this._renderArea(areaId)
                  )
                : html`<p class="empty">
                    ${this._localize(
                      "ui.panel.config.areas.dialog.empty_unassigned"
                    )}
                  </p>`
            }
          </ha-list-base>
        </ha-sortable>
      </div>
    `;
  }

  private _renderArea(areaId: string) {
    const area = this._areas[areaId];
    if (!area) {
      return nothing;
    }

    return html`
      <ha-list-item-base .sortableData=${area}>
        ${
          area.icon
            ? html`<ha-icon slot="start" .icon=${area.icon}></ha-icon>`
            : html`<ha-svg-icon
                slot="start"
                .path=${mdiTextureBox}
              ></ha-svg-icon>`
        }
        <span slot="headline">${area.name}</span>
        <ha-svg-icon
          class="area-handle"
          slot="end"
          .path=${mdiDragHorizontalVariant}
        ></ha-svg-icon>
      </ha-list-item-base>
    `;
  }

  private _floorMoved(ev: CustomEvent): void {
    ev.stopPropagation();
    if (!this._hierarchy) {
      return;
    }

    const { oldIndex, newIndex } = ev.detail;
    const newFloors = [...this._hierarchy.floors];
    const [movedFloor] = newFloors.splice(oldIndex, 1);
    newFloors.splice(newIndex, 0, movedFloor);

    this._hierarchy = {
      ...this._hierarchy,
      floors: newFloors,
    };
    this._updateDirtyState(this._currentOrder());
  }

  private _areaMoved(ev: CustomEvent): void {
    ev.stopPropagation();
    if (!this._hierarchy) {
      return;
    }

    const { floor } = ev.currentTarget as HTMLElement & { floor: string };
    const { oldIndex, newIndex } = ev.detail;
    const floorId = floor === UNASSIGNED_FLOOR ? null : floor;

    if (floorId === null) {
      // Reorder unassigned areas
      const newAreas = [...this._hierarchy.areas];
      const [movedArea] = newAreas.splice(oldIndex, 1);
      newAreas.splice(newIndex, 0, movedArea);

      this._hierarchy = {
        ...this._hierarchy,
        areas: newAreas,
      };
    } else {
      // Reorder areas within a floor
      this._hierarchy = {
        ...this._hierarchy,
        floors: this._hierarchy.floors.map((f) => {
          if (f.id === floorId) {
            const newAreas = [...f.areas];
            const [movedArea] = newAreas.splice(oldIndex, 1);
            newAreas.splice(newIndex, 0, movedArea);
            return { ...f, areas: newAreas };
          }
          return f;
        }),
      };
    }
    this._updateDirtyState(this._currentOrder());
  }

  private _areaAdded(ev: CustomEvent): void {
    ev.stopPropagation();
    if (!this._hierarchy) {
      return;
    }

    const { floor } = ev.currentTarget as HTMLElement & { floor: string };
    const { data: area, index } = ev.detail as {
      data: AreaRegistryEntry;
      index: number;
    };

    const newFloorId = floor === UNASSIGNED_FLOOR ? null : floor;

    // Update hierarchy
    const newUnassignedAreas = this._hierarchy.areas.filter(
      (id) => id !== area.area_id
    );
    if (newFloorId === null) {
      // Add to unassigned at the specified index
      newUnassignedAreas.splice(index, 0, area.area_id);
    }

    this._hierarchy = {
      ...this._hierarchy,
      floors: this._hierarchy.floors.map((f) => {
        if (f.id === newFloorId) {
          // Add to new floor at the specified index
          const newAreas = [...f.areas];
          newAreas.splice(index, 0, area.area_id);
          return { ...f, areas: newAreas };
        }
        // Remove from old floor
        return {
          ...f,
          areas: f.areas.filter((id) => id !== area.area_id),
        };
      }),
      areas: newUnassignedAreas,
    };
    this._updateDirtyState(this._currentOrder());
  }

  private _computeFloorChanges(): FloorChange[] {
    if (!this._hierarchy) {
      return [];
    }

    const changes: FloorChange[] = [];

    // Check areas assigned to floors
    for (const floor of this._hierarchy.floors) {
      for (const areaId of floor.areas) {
        const originalFloorId = this._areas[areaId]?.floor_id ?? null;
        if (floor.id !== originalFloorId) {
          changes.push({ areaId, floorId: floor.id });
        }
      }
    }

    // Check unassigned areas
    for (const areaId of this._hierarchy.areas) {
      const originalFloorId = this._areas[areaId]?.floor_id ?? null;
      if (originalFloorId !== null) {
        changes.push({ areaId, floorId: null });
      }
    }

    return changes;
  }

  private async _save(): Promise<void> {
    if (!this._hierarchy || this._saving) {
      return;
    }

    this._saving = true;

    try {
      const areaOrder = getAreasOrder(this._hierarchy);
      const floorOrder = getFloorOrder(this._hierarchy);

      // Update floor assignments for areas that changed floors
      const floorChanges = this._computeFloorChanges();
      const floorChangePromises = floorChanges.map(({ areaId, floorId }) =>
        updateAreaRegistryEntry(this._api.callWS, areaId, {
          floor_id: floorId,
        })
      );

      await Promise.all(floorChangePromises);

      // Reorder areas and floors
      await reorderAreaRegistryEntries(this._api.callWS, areaOrder);
      await reorderFloorRegistryEntries(this._api.callWS, floorOrder);

      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err: any) {
      showToast(this, {
        message:
          err.message ||
          this._localize("ui.panel.config.areas.dialog.reorder_failed"),
      });
      this._saving = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-dialog {
          max-height: 90%;
          --dialog-content-padding: var(--ha-space-2) var(--ha-space-6);
        }

        @media all and (max-width: 580px), all and (max-height: 500px) {
          ha-dialog {
            min-width: 100%;
            min-height: 100%;
          }
        }

        .floors {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .floor {
          border: 1px solid var(--divider-color);
          border-radius: var(
            --ha-card-border-radius,
            var(--ha-border-radius-lg)
          );
          overflow: hidden;
        }

        .floor.unassigned {
          margin-top: 16px;
        }

        .floor-header {
          display: flex;
          align-items: center;
          padding: 12px 16px;
          background-color: var(--secondary-background-color);
          gap: 12px;
        }

        .floor-name {
          flex: 1;
          font-weight: var(--ha-font-weight-medium);
        }

        .floor-handle {
          cursor: grab;
          color: var(--secondary-text-color);
        }

        ha-list-item-base::part(start) {
          color: var(--ha-color-text-secondary);
        }

        ha-list-item-base.sortable-ghost {
          border-radius: calc(
            var(--ha-card-border-radius, var(--ha-border-radius-lg)) - 1px
          );
          box-shadow: inset 0 0 0 2px var(--primary-color);
        }

        .area-handle {
          cursor: grab;
          color: var(--secondary-text-color);
        }

        .empty {
          text-align: center;
          color: var(--secondary-text-color);
          font-style: italic;
          margin: 0;
          padding: 12px 16px;
          order: 1;
        }

        ha-list-base:has(ha-list-item-base) .empty {
          display: none;
        }

        .content {
          padding-top: 16px;
          padding-bottom: 16px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-areas-floors-order": DialogAreasFloorsOrder;
  }
}
