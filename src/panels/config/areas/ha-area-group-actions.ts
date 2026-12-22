import type { ContextType } from "@lit/context";
import { mdiDotsVertical, mdiPencil, mdiSofa } from "@mdi/js";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import type { AreaRegistryEntry } from "../../../data/area/area_registry";
import { updateAreaRegistryEntry } from "../../../data/area/area_registry";
import { apiContext } from "../../../data/context";
import { showAreaRegistryDetailDialog } from "./show-dialog-area-registry-detail";

/**
 * @slot - More `ha-dropdown-item`s for the menu, which the page handles.
 */
@customElement("ha-area-group-actions")
export class HaAreaGroupActions extends LitElement {
  @property({ attribute: false }) public area?: AreaRegistryEntry;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected render() {
    if (!this.area) {
      return nothing;
    }
    return html`<ha-dropdown @wa-select=${this._handleAction}>
      <ha-icon-button
        slot="trigger"
        .label=${this._localize("ui.common.overflow_menu_for", {
          name: this.area.name,
        })}
        .path=${mdiDotsVertical}
      ></ha-icon-button>
      <ha-dropdown-item value="edit">
        <ha-svg-icon slot="icon" .path=${mdiPencil}></ha-svg-icon>
        ${this._localize("ui.panel.config.areas.edit_area")}
      </ha-dropdown-item>
      <ha-dropdown-item value="open">
        <ha-svg-icon slot="icon" .path=${mdiSofa}></ha-svg-icon>
        ${this._localize("ui.panel.config.areas.open_area")}
      </ha-dropdown-item>
      <slot></slot>
    </ha-dropdown>`;
  }

  private _handleAction(ev: HaDropdownSelectEvent) {
    const area = this.area!;
    if (ev.detail.item.value === "open") {
      navigate(`/config/areas/area/${area.area_id}`);
      return;
    }
    if (ev.detail.item.value !== "edit") {
      return;
    }
    showAreaRegistryDetailDialog(this, {
      entry: area,
      updateEntry: (updates) =>
        updateAreaRegistryEntry(this._api.callWS, area.area_id, updates),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-area-group-actions": HaAreaGroupActions;
  }
}
