import { mdiCheckCircle, mdiDeleteForever, mdiRestore } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import type { ContextType } from "@lit/context";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-dialog";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { apiContext } from "../../../../../data/context";
import { hardResetController } from "../../../../../data/zwave_js";
import { haStyleDialog } from "../../../../../resources/styles";
import type { ZWaveJSHardResetControllerDialogParams } from "./show-dialog-zwave_js-hard-reset-controller";
import { showConfirmationDialog } from "../../../../../dialogs/generic/show-dialog-box";
import { navigate } from "../../../../../common/navigate";

enum ResetStatus {
  NotStarted,
  InProgress,
  Done,
}

const iconMap = {
  [ResetStatus.NotStarted]: mdiDeleteForever,
  [ResetStatus.InProgress]: mdiRestore,
  [ResetStatus.Done]: mdiCheckCircle,
};

@customElement("dialog-zwave_js-hard-reset-controller")
class DialogZWaveJSHardResetController extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _entryId?: string;

  @state() private _resetStatus = ResetStatus.NotStarted;

  @state() private _open = false;

  public showDialog(params: ZWaveJSHardResetControllerDialogParams): void {
    this._entryId = params.entryId;
    this._open = true;
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._entryId = undefined;
    this._resetStatus = ResetStatus.NotStarted;

    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._entryId) {
      return nothing;
    }

    return html`<ha-dialog
      .open=${this._open}
      header-title=${this._localize(
        `ui.panel.config.zwave_js.hard_reset_controller.${
          ResetStatus[this._resetStatus]
        }.title`
      )}
      @closed=${this._dialogClosed}
    >
      <div class="flex-container">
        <div>
          <ha-svg-icon
            .path=${iconMap[this._resetStatus]}
            class="icon"
          ></ha-svg-icon>
        </div>
        <p>
          ${this._localize(
            `ui.panel.config.zwave_js.hard_reset_controller.${
              ResetStatus[this._resetStatus]
            }.body`
          )}
        </p>
      </div>
      ${
        this._resetStatus === ResetStatus.NotStarted
          ? html`<ha-dialog-footer slot="footer">
              <ha-button
                slot="secondaryAction"
                appearance="plain"
                @click=${this.closeDialog}
              >
                ${this._localize("ui.common.cancel")}
              </ha-button>
              <ha-button
                slot="primaryAction"
                @click=${this._hardResetController}
              >
                ${this._localize("ui.common.continue")}
              </ha-button>
            </ha-dialog-footer>`
          : nothing
      }
    </ha-dialog>`;
  }

  private async _hardResetController(): Promise<void> {
    if (
      await showConfirmationDialog(this, {
        text: this._localize(
          `ui.panel.config.zwave_js.hard_reset_controller.confirmation`
        ),
        dismissText: this._localize("ui.common.cancel"),
        confirmText: this._localize("ui.common.continue"),
        destructive: true,
      })
    ) {
      this._resetStatus = ResetStatus.InProgress;
      const deviceId = await hardResetController(
        this._api.callWS,
        this._entryId!
      );
      setTimeout(() => navigate(`/config/devices/device/${deviceId}`), 0);
      this._resetStatus = ResetStatus.Done;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        .icon {
          color: var(--label-badge-red);
        }
        .flex-container {
          display: flex;
          align-items: center;
          margin-bottom: 5px;
        }

        ha-svg-icon {
          width: 68px;
          height: 48px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-zwave_js-hard-reset-controller": DialogZWaveJSHardResetController;
  }
}
