import type { ContextType } from "@lit/context";
import { mdiDelete } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { fireEvent } from "../../../../../common/dom/fire_event";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-spinner";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/list/ha-list-base";
import { apiContext } from "../../../../../data/context";
import type {
  MatterFabricData,
  MatterNodeDiagnostics,
} from "../../../../../data/matter";
import {
  getMatterNodeDiagnostics,
  removeMatterFabric,
} from "../../../../../data/matter";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../../dialogs/generic/show-dialog-box";
import { haStyleDialog } from "../../../../../resources/styles";
import type { MatterManageFabricsDialogParams } from "./show-dialog-matter-manage-fabrics";

@customElement("dialog-matter-manage-fabrics")
class DialogMatterManageFabrics extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private device_id?: string;

  @state() private _nodeDiagnostics?: MatterNodeDiagnostics;

  @state() private _open = false;

  public async showDialog(
    params: MatterManageFabricsDialogParams
  ): Promise<void> {
    this.device_id = params.device_id;
    this._open = true;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("device_id") && this.device_id) {
      this._fetchNodeDetails();
    }
  }

  protected render() {
    if (!this.device_id) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          "ui.panel.config.matter.manage_fabrics.title"
        )}
        @closed=${this._dialogClosed}
      >
        <p>
          ${this._localize("ui.panel.config.matter.manage_fabrics.fabrics")}
        </p>
        ${
          this._nodeDiagnostics
            ? html`<ha-list-base
                aria-label=${this._localize(
                  "ui.panel.config.matter.manage_fabrics.title"
                )}
              >
                ${this._nodeDiagnostics.active_fabrics.map(
                  (fabric) =>
                    html`<ha-list-item-base
                      .headline=${String(
                        fabric.vendor_name ||
                          fabric.fabric_label ||
                          fabric.vendor_id
                      )}
                    >
                      ${
                        this._nodeDiagnostics!.available &&
                        fabric.fabric_index !==
                          this._nodeDiagnostics!.active_fabric_index
                          ? html`<ha-icon-button
                              slot="end"
                              .label=${this._localize("ui.common.remove")}
                              .path=${mdiDelete}
                              .fabric=${fabric}
                              @click=${this._removeFabric}
                            ></ha-icon-button>`
                          : nothing
                      }
                    </ha-list-item-base>`
                )}
              </ha-list-base>`
            : html`<div class="center">
                <ha-spinner></ha-spinner>
              </div>`
        }
      </ha-dialog>
    `;
  }

  private async _fetchNodeDetails() {
    if (!this.device_id) {
      return;
    }

    try {
      this._nodeDiagnostics = await getMatterNodeDiagnostics(
        this._api.callWS,
        this.device_id
      );
    } catch (_err: any) {
      this._nodeDiagnostics = undefined;
    }
  }

  private async _removeFabric(ev) {
    const fabric: MatterFabricData = ev.target.fabric;
    if (this._nodeDiagnostics!.active_fabric_index === fabric.fabric_index) {
      return;
    }
    const fabricName =
      fabric.vendor_name || fabric.fabric_label || fabric.vendor_id.toString();
    const confirm = await showConfirmationDialog(this, {
      title: this._localize(
        "ui.panel.config.matter.manage_fabrics.remove_fabric_confirm_header",
        { fabric: fabricName }
      ),
      text: this._localize(
        "ui.panel.config.matter.manage_fabrics.remove_fabric_confirm_text",
        { fabric: fabricName }
      ),
      warning: true,
    });

    if (!confirm) {
      return;
    }

    try {
      await removeMatterFabric(
        this._api.callWS,
        this.device_id!,
        fabric.fabric_index
      );
      this._fetchNodeDetails();
    } catch (_err: any) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.matter.manage_fabrics.remove_fabric_failed_header",
          { fabric: fabricName }
        ),
        text: this._localize(
          "ui.panel.config.matter.manage_fabrics.remove_fabric_failed_text"
        ),
      });
    }
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this.device_id = undefined;
    this._nodeDiagnostics = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        ha-dialog {
          --dialog-content-padding: 0;
        }
        ha-list-item-base {
          --ha-row-item-padding-inline: var(--ha-space-6) var(--ha-space-4);
          --ha-row-item-padding-block: 0;
        }
        p {
          margin: 8px 24px;
        }
        .center {
          display: flex;
          align-items: center;
          justify-content: center;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-matter-manage-fabrics": DialogMatterManageFabrics;
  }
}
