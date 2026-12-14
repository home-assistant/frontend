import type { ContextType } from "@lit/context";
import { mdiFloorPlan, mdiSofa } from "@mdi/js";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import "../../../components/ha-adaptive-dialog";
import "../../../components/ha-icon-next";
import "../../../components/ha-svg-icon";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import { internationalizationContext } from "../../../data/context";
import { DialogMixin } from "../../../dialogs/dialog-mixin";
import type { AreasAddDialogParams } from "./show-dialog-areas-add";

@customElement("ha-dialog-areas-add")
class DialogAreasAdd extends DialogMixin<AreasAddDialogParams>(LitElement) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  protected render() {
    if (!this.params) {
      return nothing;
    }
    return html`
      <ha-adaptive-dialog
        open
        header-title=${this._i18n.localize(
          "ui.panel.config.areas.picker.add_dialog.title"
        )}
      >
        <ha-list-base>
          <ha-list-item-button
            .headline=${this._i18n.localize(
              "ui.panel.config.areas.picker.add_dialog.floor"
            )}
            .supportingText=${this._i18n.localize(
              "ui.panel.config.areas.picker.add_dialog.floor_description"
            )}
            @click=${this._createFloor}
          >
            <ha-svg-icon slot="start" .path=${mdiFloorPlan}></ha-svg-icon>
            <ha-icon-next slot="end"></ha-icon-next>
          </ha-list-item-button>
          <ha-list-item-button
            .headline=${this._i18n.localize(
              "ui.panel.config.areas.picker.add_dialog.area"
            )}
            .supportingText=${this._i18n.localize(
              "ui.panel.config.areas.picker.add_dialog.area_description"
            )}
            @click=${this._createArea}
          >
            <ha-svg-icon slot="start" .path=${mdiSofa}></ha-svg-icon>
            <ha-icon-next slot="end"></ha-icon-next>
          </ha-list-item-button>
        </ha-list-base>
      </ha-adaptive-dialog>
    `;
  }

  private async _createFloor() {
    const { createFloor } = this.params!;
    await this.closeDialog();
    createFloor();
  }

  private async _createArea() {
    const { createArea } = this.params!;
    await this.closeDialog();
    createArea();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-areas-add": DialogAreasAdd;
  }
}
