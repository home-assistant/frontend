import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-button";
import "../../components/ha-dialog";
import "../../components/ha-dialog-footer";
import "../../components/ha-service-control";
import type { ServiceAction } from "../../data/script";
import { DialogMixin } from "../dialog-mixin";
import type { PerformActionDialogParams } from "./show-dialog-perform-action";

@customElement("dialog-perform-action")
class DialogPerformAction extends DialogMixin<PerformActionDialogParams>(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _value?: ServiceAction;

  public connectedCallback(): void {
    super.connectedCallback();
    this._value = this.params?.value;
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }

    return html`
      <ha-dialog
        open
        width="medium"
        header-title=${
          this.params.title ??
          this._localize(
            "ui.panel.lovelace.editor.action-editor.actions.perform-action"
          )
        }
      >
        <ha-service-control
          autofocus
          narrow
          .value=${this._value}
          @value-changed=${this._valueChanged}
        ></ha-service-control>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            .disabled=${!this._value?.action}
            @click=${this._save}
          >
            ${this._localize("ui.common.save")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _valueChanged(ev: CustomEvent<{ value: ServiceAction }>) {
    ev.stopPropagation();
    this._value = ev.detail.value;
  }

  private _save() {
    if (!this._value?.action) {
      return;
    }
    this.params?.save(this._value);
    this.closeDialog();
  }

  static styles = css`
    ha-service-control {
      display: block;
      --service-control-padding: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-perform-action": DialogPerformAction;
  }
}
