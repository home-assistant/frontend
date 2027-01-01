import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-button";
import "../../components/ha-dialog-footer";
import "../../components/ha-dialog";
import type { UpdateBackupDialogParams } from "./show-update-backup-dialog";

@customElement("dialog-update-backup")
class DialogBox extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _params?: UpdateBackupDialogParams;

  @state() private _open = false;

  @state() private _closeState?: "canceled" | "submitted";

  public async showDialog(params: UpdateBackupDialogParams): Promise<void> {
    this._params = params;
    this._open = true;
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize("ui.dialogs.update_backup.title")}
        width="small"
        @closed=${this._dialogClosed}
      >
        <p>${this._localize("ui.dialogs.update_backup.text")}</p>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this._no}
          >
            ${this._localize("ui.common.no")}
          </ha-button>
          <ha-button slot="primaryAction" @click=${this._yes}>
            ${this._localize("ui.dialogs.update_backup.create")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _no(): void {
    this._closeState = "submitted";
    if (this._params!.submit) {
      this._params!.submit(false);
    }
    this.closeDialog();
  }

  private _yes(): void {
    this._closeState = "submitted";
    if (this._params!.submit) {
      this._params!.submit(true);
    }
    this.closeDialog();
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    if (!this._closeState) {
      this._params?.cancel?.();
    }
    this._closeState = undefined;
    this._params = undefined;
    this._open = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  static styles = css`
    p {
      margin: 0;
      color: var(--primary-text-color);
    }
    ha-dialog {
      /* Place above other dialogs */
      --dialog-z-index: 104;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-update-backup": DialogBox;
  }
}
