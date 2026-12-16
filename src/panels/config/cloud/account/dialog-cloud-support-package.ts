import type { PropertyValues } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-markdown-element";
import "../../../../components/ha-dialog";
import "../../../../components/ha-spinner";
import { fetchSupportPackage } from "../../../../data/cloud";
import { apiContext } from "../../../../data/context";
import type { HomeAssistantApi } from "../../../../types";
import { fileDownload } from "../../../../util/file_download";

@customElement("dialog-cloud-support-package")
export class DialogSupportPackage extends LitElement {
  @state() private _open = false;

  @state() private _supportPackage?: string;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  public showDialog() {
    this._open = true;
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_open") && this._open) {
      this._loadSupportPackage();
    }
  }

  private _dialogClosed(): void {
    this._open = false;
    this._supportPackage = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  public closeDialog() {
    this._open = false;
    return true;
  }

  protected render() {
    return html`
      <ha-dialog
        .open=${this._open}
        width="full"
        .headerTitle=${this._localize(
          "ui.panel.config.cloud.account.download_support_package"
        )}
        @closed=${this._dialogClosed}
      >
        ${
          this._supportPackage
            ? html`<ha-markdown-element
                .content=${this._supportPackage}
                breaks
              ></ha-markdown-element>`
            : html`
                <div class="progress-container">
                  <ha-spinner></ha-spinner>
                  ${this._localize(
                    "ui.panel.config.cloud.account.support_package_generating_preview"
                  )}...
                </div>
              `
        }
        <div slot="footer" class="footer">
          <ha-alert>
            ${this._localize(
              "ui.panel.config.cloud.account.support_package_privacy_warning"
            )}
          </ha-alert>
          <hr />
          <ha-dialog-footer>
            <ha-button
              slot="secondaryAction"
              appearance="plain"
              @click=${this.closeDialog}
            >
              ${this._localize("ui.common.close")}
            </ha-button>
            <ha-button slot="primaryAction" @click=${this._download}>
              ${this._localize("ui.common.download")}
            </ha-button>
          </ha-dialog-footer>
        </div>
      </ha-dialog>
    `;
  }

  private async _loadSupportPackage() {
    const supportPackage = await fetchSupportPackage(this._api.callApi);
    if (this._open) {
      this._supportPackage = supportPackage;
    }
  }

  private async _download() {
    fileDownload(
      "data:text/plain;charset=utf-8," +
        encodeURIComponent(this._supportPackage || ""),
      "support-package.md"
    );
  }

  static styles = css`
    .progress-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: calc(90vh - 260px);
      width: 100%;
    }

    .footer {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      justify-content: flex-start;
      gap: var(--ha-space-3);
      width: 100%;
    }
    ha-dialog-footer {
      display: block;
      width: 100%;
    }
    hr {
      border: none;
      border-top: 1px solid var(--divider-color);
      width: 100%;
      margin: 0;
    }
    table,
    th,
    td {
      border: none;
    }

    table {
      width: 100%;
      display: table;
      border-collapse: collapse;
      border-spacing: 0;
    }

    table tr {
      border-bottom: none;
    }

    table > tbody > tr:nth-child(odd) {
      background-color: rgba(var(--rgb-primary-text-color), 0.04);
    }

    table > tbody > tr > td {
      border-radius: var(--ha-border-radius-square);
    }

    table > tbody > tr {
      transition: background-color 0.25s ease;
    }

    table > tbody > tr:hover {
      background-color: rgba(var(--rgb-primary-text-color), 0.08);
    }

    tr {
      border-bottom: 1px solid var(--divider-color);
    }

    td,
    th {
      padding: 15px 5px;
      display: table-cell;
      text-align: left;
      vertical-align: middle;
      border-radius: var(--ha-border-radius-sm);
    }
    details {
      background-color: var(--secondary-background-color);
      padding: 16px 24px;
      margin: 8px 0;
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-border-radius-xl);
    }
    summary {
      font-weight: var(--ha-font-weight-bold);
      cursor: pointer;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-cloud-support-package": DialogSupportPackage;
  }
}
