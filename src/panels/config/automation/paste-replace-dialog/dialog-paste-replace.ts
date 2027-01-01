import { css, type CSSResultGroup, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-dialog";
import "../../../../components/ha-yaml-editor";
import { DialogMixin } from "../../../../dialogs/dialog-mixin";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import type { PasteReplaceDialogParams } from "./show-dialog-paste-replace";

@customElement("ha-dialog-paste-replace")
class DialogPasteReplace extends DialogMixin<PasteReplaceDialogParams>(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public disconnectedCallback(): void {
    this.params?.onClose();
    super.disconnectedCallback();
  }

  public render() {
    if (!this.params) {
      return nothing;
    }

    return html`
      <ha-dialog
        open
        header-title=${this._localize(
          `ui.panel.config.${this.params.domain}.editor.paste_confirm.title`
        )}
      >
        <p>
          ${this._localize(
            `ui.panel.config.${this.params.domain}.editor.paste_confirm.text`
          )}
        </p>

        <ha-yaml-editor
          .defaultValue=${this.params?.pastedConfig}
          read-only
        ></ha-yaml-editor>

        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this._handleAppend}
          >
            ${this._localize("ui.common.append")}
          </ha-button>
          <ha-button slot="primaryAction" @click=${this._handleReplace}>
            ${this._localize("ui.common.replace")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _handleReplace() {
    this.params?.onReplace();
    this.closeDialog();
  }

  private _handleAppend() {
    this.params?.onAppend();
    this.closeDialog();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        h3 {
          margin: 0;
          font-size: inherit;
          font-weight: inherit;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-paste-replace": DialogPasteReplace;
  }
}
