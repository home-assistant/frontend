import { mdiCheckCircle, mdiCloseCircle } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { transform } from "../../../../../common/decorators/transform";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { blankBeforePercent } from "../../../../../common/translations/blank_before_percent";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-dialog";
import "../../../../../components/progress/ha-progress-ring";
import {
  connectionContext,
  internationalizationContext,
} from "../../../../../data/context";
import { reinterviewZwaveNode } from "../../../../../data/zwave_js";
import { haStyleDialog } from "../../../../../resources/styles";
import type { HomeAssistantConnection } from "../../../../../types";
import type { ZWaveJSReinterviewNodeDialogParams } from "./show-dialog-zwave_js-reinterview-node";

@customElement("dialog-zwave_js-reinterview-node")
class DialogZWaveJSReinterviewNode extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection!: Connection;

  @state() private device_id?: string;

  @state() private _status?: string;

  // Completed interview stages for rendering checklists
  // Can be removed once min schema is bumped to 50
  @state() private _stages?: string[];

  @state() private _progress?: number;

  @state() private _open = false;

  private _subscribed?: Promise<UnsubscribeFunc>;

  public async showDialog(
    params: ZWaveJSReinterviewNodeDialogParams
  ): Promise<void> {
    this._stages = undefined;
    this._progress = undefined;
    this.device_id = params.device_id;
    this._open = true;
  }

  protected render() {
    if (!this.device_id) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._i18n.localize(
          "ui.panel.config.zwave_js.reinterview_node.title"
        )}
        @closed=${this._dialogClosed}
      >
        ${
          !this._status
            ? html`
                <p>
                  ${this._i18n.localize(
                    "ui.panel.config.zwave_js.reinterview_node.introduction"
                  )}
                </p>
                <p>
                  <em>
                    ${this._i18n.localize(
                      "ui.panel.config.zwave_js.reinterview_node.battery_device_warning"
                    )}
                  </em>
                </p>
              `
            : ``
        }
        ${
          this._status === "started"
            ? html`
                <div class="flex-container">
                  ${
                    this._progress !== undefined
                      ? html`
                          <ha-progress-ring
                            size="large"
                            .value=${this._progress}
                            aria-label=${this._i18n.localize(
                              "ui.panel.config.zwave_js.reinterview_node.in_progress"
                            )}
                          >
                            ${Math.round(this._progress)}${blankBeforePercent(
                              this._i18n.locale
                            )}%
                          </ha-progress-ring>
                        `
                      : html`<ha-spinner></ha-spinner>`
                  }
                  <div class="status">
                    <p>
                      <b>
                        ${this._i18n.localize(
                          "ui.panel.config.zwave_js.reinterview_node.in_progress"
                        )}
                      </b>
                    </p>
                    <p>
                      ${this._i18n.localize(
                        "ui.panel.config.zwave_js.reinterview_node.run_in_background"
                      )}
                    </p>
                  </div>
                </div>
              `
            : ``
        }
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
                      ${this._i18n.localize(
                        "ui.panel.config.zwave_js.reinterview_node.interview_failed"
                      )}
                    </p>
                  </div>
                </div>
              `
            : ``
        }
        ${
          this._status === "finished"
            ? html`
                <div class="flex-container">
                  <ha-svg-icon
                    .path=${mdiCheckCircle}
                    class="success"
                  ></ha-svg-icon>
                  <div class="status">
                    <p>
                      ${this._i18n.localize(
                        "ui.panel.config.zwave_js.reinterview_node.interview_complete"
                      )}
                    </p>
                  </div>
                </div>
              `
            : ``
        }
        ${
          this._progress === undefined && this._stages
            ? html`
                <div class="stages">
                  ${this._stages.map(
                    (stage) => html`
                      <span class="stage">
                        <ha-svg-icon
                          .path=${mdiCheckCircle}
                          class="success"
                        ></ha-svg-icon>
                        ${stage}
                      </span>
                    `
                  )}
                </div>
              `
            : ""
        }
        <ha-dialog-footer slot="footer">
          ${
            !this._status
              ? html`
                  <ha-button
                    slot="primaryAction"
                    @click=${this._startReinterview}
                  >
                    ${this._i18n.localize(
                      "ui.panel.config.zwave_js.reinterview_node.start_reinterview"
                    )}
                  </ha-button>
                `
              : html`
                  <ha-button slot="primaryAction" @click=${this.closeDialog}>
                    ${this._i18n.localize("ui.common.close")}
                  </ha-button>
                `
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _startReinterview(): void {
    this._subscribed = reinterviewZwaveNode(
      this._connection,
      this.device_id!,
      this._handleMessage.bind(this)
    );
  }

  private _handleMessage(message: any): void {
    if (message.event === "interview started") {
      this._status = "started";
    }
    if (message.event === "interview progress") {
      this._status = "started";
      this._progress = message.progress;
    }
    // If upstream supports granular progress reporting,
    // ignore the legacy per-stage events that drive the stage checklist.
    if (
      message.event === "interview stage completed" &&
      this._progress === undefined
    ) {
      if (this._stages === undefined) {
        this._stages = [message.stage];
      } else {
        this._stages = [...this._stages, message.stage];
      }
    }
    if (message.event === "interview failed") {
      this._unsubscribe();
      this._status = "failed";
    }
    if (message.event === "interview completed") {
      this._unsubscribe();
      this._status = "finished";
    }
  }

  private _unsubscribe(): void {
    if (this._subscribed) {
      this._subscribed.then((unsub) => unsub());
      this._subscribed = undefined;
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this.device_id = undefined;
    this._status = undefined;
    this._stages = undefined;
    this._progress = undefined;

    this._unsubscribe();

    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  static get styles(): CSSResultGroup {
    return [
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

        .stage ha-svg-icon {
          width: 16px;
          height: 16px;
        }
        .stage {
          padding: 8px;
        }

        ha-svg-icon {
          width: 68px;
          height: 48px;
        }

        .flex-container ha-spinner,
        .flex-container ha-progress-ring,
        .flex-container ha-svg-icon {
          margin-right: 20px;
          margin-inline-end: 20px;
          margin-inline-start: initial;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-zwave_js-reinterview-node": DialogZWaveJSReinterviewNode;
  }
}
