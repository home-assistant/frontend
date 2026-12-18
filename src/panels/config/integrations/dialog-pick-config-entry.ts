import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-dialog";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import { ERROR_STATES, RECOVERABLE_STATES } from "../../../data/config_entries";
import type { PickConfigEntryDialogParams } from "./show-pick-config-entry-dialog";

@customElement("dialog-pick-config-entry")
export class DialogPickConfigEntry extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _params?: PickConfigEntryDialogParams;

  @state() private _open = false;

  public showDialog(params: PickConfigEntryDialogParams): void {
    this._params = params;
    this._open = true;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  public closeDialog(): void {
    this._open = false;
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const title = this._localize(
      `component.${this._params.domain}.config_subentries.${this._params.subFlowType}.initiate_flow.user`
    );
    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${title}
        @closed=${this._dialogClosed}
      >
        <ha-list-base>
          ${this._params.configEntries.map(
            (entry) =>
              html`<ha-list-item-button
                @click=${this._itemPicked}
                .entry=${entry}
                .disabled=${
                  !ERROR_STATES.includes(entry.state) &&
                  !RECOVERABLE_STATES.includes(entry.state)
                }
                ><span slot="headline"
                  >${entry.title}</span
                ></ha-list-item-button
              >`
          )}
        </ha-list-base>
      </ha-dialog>
    `;
  }

  private _itemPicked(ev: Event) {
    this._params?.configEntryPicked((ev.currentTarget as any).entry);
    this.closeDialog();
  }

  static styles = css`
    ha-dialog {
      --dialog-content-padding: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-pick-config-entry": DialogPickConfigEntry;
  }
}
