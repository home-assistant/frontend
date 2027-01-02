import type { ContextType } from "@lit/context";
import {
  mdiAlertCircle,
  mdiCheckCircle,
  mdiCloseCircle,
  mdiContentCopy,
} from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { copyToClipboard } from "../../../../../common/util/copy-clipboard";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-icon-button";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/list/ha-list-base";
import { apiContext } from "../../../../../data/context";
import { pingMatterNode } from "../../../../../data/matter";
import { haStyle, haStyleDialog } from "../../../../../resources/styles";
import { showToast } from "../../../../../util/toast";
import type { MatterPingNodeDialogParams } from "./show-dialog-matter-ping-node";

@customElement("dialog-matter-ping-node")
class DialogMatterPingNode extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private device_id?: string;

  @state() private _status?: "started" | "failed";

  @state() private _pingResultEntries?: [
    ip_address: string,
    success: boolean,
  ][];

  @state() private _open = false;

  public async showDialog(params: MatterPingNodeDialogParams): Promise<void> {
    this.device_id = params.device_id;
    this._open = true;
  }

  private async _copyIpToClipboard(ev) {
    const ip = ev.currentTarget.ip;
    await copyToClipboard(ip);
    showToast(this, {
      message: this._localize("ui.common.copied_clipboard"),
    });
  }

  protected render() {
    if (!this.device_id) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize("ui.panel.config.matter.ping_node.title")}
        @closed=${this._dialogClosed}
      >
        ${
          this._status === "failed"
            ? html`
                <div class="flex-container">
                  <ha-svg-icon
                    .path=${mdiCloseCircle}
                    class="failed"
                  ></ha-svg-icon>
                  <div class="status">
                    <p>
                      ${this._localize(
                        this._pingResultEntries
                          ? "ui.panel.config.matter.ping_node.no_ip_found"
                          : "ui.panel.config.matter.ping_node.ping_failed"
                      )}
                    </p>
                  </div>
                </div>
              `
            : this._pingResultEntries
              ? html`
                  <h2>
                    ${this._localize(
                      "ui.panel.config.matter.ping_node.ping_complete"
                    )}
                  </h2>
                  <ha-list-base
                    aria-label=${this._localize(
                      "ui.panel.config.matter.ping_node.ping_complete"
                    )}
                  >
                    ${this._pingResultEntries.map(
                      ([ip, success]) =>
                        html`<ha-list-item-base
                          .headline=${ip}
                          .supportingText=${this._localize(
                            success
                              ? "ui.panel.config.matter.ping_node.reachable"
                              : "ui.panel.config.matter.ping_node.not_reachable"
                          )}
                        >
                          <ha-svg-icon
                            slot="end"
                            .path=${success ? mdiCheckCircle : mdiAlertCircle}
                            class=${success ? "success" : "failed"}
                          ></ha-svg-icon>
                          <ha-icon-button
                            slot="end"
                            .label=${this._localize("ui.common.copy")}
                            .path=${mdiContentCopy}
                            .ip=${ip}
                            @click=${this._copyIpToClipboard}
                          ></ha-icon-button>
                        </ha-list-item-base>`
                    )}
                  </ha-list-base>
                `
              : this._status === "started"
                ? html`
                    <div class="flex-container">
                      <ha-spinner></ha-spinner>
                      <div class="status">
                        <p>
                          <b>
                            ${this._localize(
                              "ui.panel.config.matter.ping_node.in_progress"
                            )}
                          </b>
                        </p>
                      </div>
                    </div>
                  `
                : html`
                    <p>
                      ${this._localize(
                        "ui.panel.config.matter.ping_node.introduction"
                      )}
                    </p>
                    <p>
                      <em>
                        ${this._localize(
                          "ui.panel.config.matter.ping_node.battery_device_warning"
                        )}
                      </em>
                    </p>
                  `
        }
        <ha-dialog-footer slot="footer">
          ${
            this._status === "failed" ||
            this._pingResultEntries ||
            this._status === "started"
              ? html`
                  <ha-button slot="primaryAction" @click=${this.closeDialog}>
                    ${this._localize("ui.common.close")}
                  </ha-button>
                `
              : html`
                  <ha-button slot="primaryAction" @click=${this._startPing}>
                    ${this._localize(
                      "ui.panel.config.matter.ping_node.start_ping"
                    )}
                  </ha-button>
                `
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private async _startPing(): Promise<void> {
    this._status = "started";
    try {
      const pingResult = await pingMatterNode(
        this._api.callWS,
        this.device_id!
      );
      const pingResultEntries = Object.entries(pingResult);
      if (pingResultEntries.length === 0) {
        this._status = "failed";
      }

      this._pingResultEntries = pingResultEntries;
    } catch (_err) {
      this._status = "failed";
    }
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this.device_id = undefined;
    this._status = undefined;
    this._pingResultEntries = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        .success {
          color: var(--success-color);
        }

        .failed {
          color: var(--error-color);
        }

        .flex-container {
          display: flex;
          align-items: center;
        }

        .stages {
          margin-top: 16px;
        }

        .stage {
          padding: 8px;
        }

        ha-list-base {
          --ha-list-padding: var(--ha-space-2) 0;
        }

        ha-list-item-base {
          --ha-row-item-padding-inline: 0;
          --ha-row-item-padding-block: 0;
          --ha-row-item-gap: var(--ha-space-2);
        }

        .flex-container ha-spinner,
        .flex-container ha-svg-icon {
          margin-right: 20px;
        }
        .flex-container ha-svg-icon {
          width: 68px;
          height: 48px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-matter-ping-node": DialogMatterPingNode;
  }
}
