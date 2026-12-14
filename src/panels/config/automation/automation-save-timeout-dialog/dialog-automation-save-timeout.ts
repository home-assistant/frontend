import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-dialog";
import "../../../../components/ha-spinner";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import { DialogMixin } from "../../../../dialogs/dialog-mixin";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import type { AutomationSaveTimeoutDialogParams } from "./show-dialog-automation-save-timeout";

@customElement("ha-dialog-automation-save-timeout")
class DialogAutomationSaveTimeout extends DialogMixin<AutomationSaveTimeoutDialogParams>(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _saveComplete = false;

  public connectedCallback(): void {
    super.connectedCallback();
    this.params?.savedPromise.then(() => {
      this._saveComplete = true;
    });
  }

  public disconnectedCallback(): void {
    this.params?.onClose?.();
    super.disconnectedCallback();
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }

    const title = this._localize(
      "ui.panel.config.automation.editor.new_automation_setup_failed_title",
      {
        type: this._localize(
          `ui.panel.config.automation.editor.type_${this.params.type}`
        ),
      }
    );

    return html`
      <ha-dialog open header-title=${title}>
        <div class="content">
          ${this._localize(
            "ui.panel.config.automation.editor.new_automation_setup_failed_text",
            {
              type: this._localize(
                `ui.panel.config.automation.editor.type_${this.params.type}`
              ),
              types: this._localize(
                `ui.panel.config.automation.editor.type_${this.params.type}_plural`
              ),
            }
          )}
          <p></p>
          ${this._localize(
            "ui.panel.config.automation.editor.new_automation_setup_keep_waiting",
            {
              type: this._localize(
                `ui.panel.config.automation.editor.type_${this.params.type}`
              ),
            }
          )}
          ${
            this._saveComplete
              ? html`<p></p>
                  <ha-alert alert-type="success"
                    >${this._localize(
                      "ui.panel.config.automation.editor.new_automation_setup_timedout_success"
                    )}</ha-alert
                  >`
              : html`<div class="loading">
                  <ha-spinner size="medium"> </ha-spinner>
                </div>`
          }
        </div>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="primaryAction"
            @click=${this.closeDialog}
            variant=${this._saveComplete ? "brand" : "danger"}
          >
            ${this._localize(
              `ui.common.${this._saveComplete ? "ok" : "cancel"}`
            )}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        .loading {
          display: flex;
          justify-content: center;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dialog-automation-save-timeout": DialogAutomationSaveTimeout;
  }
}
