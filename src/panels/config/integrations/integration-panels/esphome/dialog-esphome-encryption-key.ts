import { mdiContentCopy } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { copyToClipboard } from "../../../../../common/util/copy-clipboard";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-dialog";
import { haStyleDialog } from "../../../../../resources/styles";
import { showToast } from "../../../../../util/toast";
import type { ESPHomeEncryptionKeyDialogParams } from "./show-dialog-esphome-encryption-key";

@customElement("dialog-esphome-encryption-key")
class DialogESPHomeEncryptionKey extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _params?: ESPHomeEncryptionKeyDialogParams;

  public async showDialog(
    params: ESPHomeEncryptionKeyDialogParams
  ): Promise<void> {
    this._params = params;
  }

  public closeDialog(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    return html`
      <ha-dialog
        open
        @closed=${this.closeDialog}
        header-title=${this._localize(
          "ui.panel.config.devices.esphome.encryption_key_title"
        )}
      >
        <div class="content">
          <p>
            ${this._localize(
              "ui.panel.config.devices.esphome.encryption_key_description"
            )}
          </p>
          <div class="key-row">
            <div class="key-container">
              <code>${this._params.encryption_key}</code>
            </div>
            <ha-icon-button
              @click=${this._copyToClipboard}
              .label=${this._localize("ui.common.copy")}
              .path=${mdiContentCopy}
            ></ha-icon-button>
          </div>
        </div>
        <ha-dialog-footer slot="footer">
          <ha-button slot="primaryAction" data-dialog="close">
            ${this._localize("ui.common.close")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private async _copyToClipboard(): Promise<void> {
    if (!this._params?.encryption_key) {
      return;
    }

    await copyToClipboard(this._params.encryption_key);
    showToast(this, {
      message: this._localize("ui.common.copied_clipboard"),
    });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        .content {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-6);
        }

        .key-row {
          display: flex;
          gap: var(--ha-space-2);
          align-items: center;
        }

        .key-container {
          flex: 1;
          border-radius: var(--ha-space-2);
          border: 1px solid var(--divider-color);
          background-color: var(
            --code-editor-background-color,
            var(--secondary-background-color)
          );
          padding: var(--ha-space-3);
          overflow: auto;
        }

        p {
          margin: 0;
          color: var(--secondary-text-color);
          line-height: var(--ha-line-height-condensed);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-esphome-encryption-key": DialogESPHomeEncryptionKey;
  }
}
