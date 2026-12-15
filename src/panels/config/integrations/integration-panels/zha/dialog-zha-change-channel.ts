import type { ContextType } from "@lit/context";
import type { TemplateResult } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/buttons/ha-progress-button";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-select";
import type { HaSelectSelectEvent } from "../../../../../components/ha-select";
import { apiContext } from "../../../../../data/context";
import { changeZHANetworkChannel } from "../../../../../data/zha";
import type { HassDialog } from "../../../../../dialogs/make-dialog-manager";
import { showAlertDialog } from "../../../../../dialogs/generic/show-dialog-box";
import { DirtyStateProviderMixin } from "../../../../../mixins/dirty-state-provider-mixin";
import type { ZHAChangeChannelDialogParams } from "./show-dialog-zha-change-channel";

const VALID_CHANNELS = [
  "auto",
  11,
  12,
  13,
  14,
  15,
  16,
  17,
  18,
  19,
  20,
  21,
  22,
  23,
  24,
  25,
  26,
];

interface ChangeChannelFormState {
  newChannel: "auto" | number;
}

@customElement("dialog-zha-change-channel")
class DialogZHAChangeChannel
  extends DirtyStateProviderMixin<ChangeChannelFormState>()(LitElement)
  implements HassDialog<ZHAChangeChannelDialogParams>
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _migrationInProgress = false;

  @state() private _params?: ZHAChangeChannelDialogParams;

  @state() private _newChannel?: "auto" | number;

  @state() private _open = false;

  public showDialog(params: ZHAChangeChannelDialogParams): void {
    this._params = params;
    this._newChannel = "auto";
    this._open = true;
    this._initDirtyTracking({ type: "shallow" }, { newChannel: "auto" });
  }

  public closeDialog(): boolean {
    if (this._migrationInProgress) {
      return false;
    }
    this._open = false;
    return true;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    this._newChannel = undefined;
    this._migrationInProgress = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this._params) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          "ui.panel.config.zha.change_channel_dialog.title"
        )}
        ?prevent-scrim-close=${this.isDirtyState || this._migrationInProgress}
        @closed=${this._dialogClosed}
      >
        <ha-alert
          alert-type="warning"
          .title=${this._localize(
            "ui.panel.config.zha.change_channel_dialog.migration_warning_title"
          )}
        >
          ${this._localize(
            "ui.panel.config.zha.change_channel_dialog.migration_warning"
          )}
        </ha-alert>

        <p>
          ${this._localize(
            "ui.panel.config.zha.change_channel_dialog.description"
          )}
        </p>

        <p>
          ${this._localize(
            "ui.panel.config.zha.change_channel_dialog.smart_explanation"
          )}
        </p>

        <ha-select
          .label=${this._localize(
            "ui.panel.config.zha.change_channel_dialog.new_channel"
          )}
          autofocus
          @selected=${this._newChannelChosen}
          .value=${String(this._newChannel)}
          .options=${VALID_CHANNELS.map((channel) => ({
            value: String(channel),
            label:
              channel === "auto"
                ? this._localize(
                    "ui.panel.config.zha.change_channel_dialog.channel_auto"
                  )
                : String(channel),
          }))}
        >
        </ha-select>

        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
            .disabled=${this._migrationInProgress}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-progress-button
            slot="primaryAction"
            .progress=${this._migrationInProgress}
            .disabled=${this._migrationInProgress}
            @click=${this._changeNetworkChannel}
          >
            ${this._localize(
              "ui.panel.config.zha.change_channel_dialog.change_channel"
            )}
          </ha-progress-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _newChannelChosen(ev: HaSelectSelectEvent): void {
    const value = ev.detail.value;
    this._newChannel = value === "auto" ? "auto" : parseInt(value, 10);
    this._updateDirtyState({ newChannel: this._newChannel });
  }

  private async _changeNetworkChannel(): Promise<void> {
    try {
      this._migrationInProgress = true;
      await changeZHANetworkChannel(this._api.callWS, this._newChannel!);
    } finally {
      this._migrationInProgress = false;
    }

    await showAlertDialog(this, {
      title: this._localize(
        "ui.panel.config.zha.change_channel_dialog.channel_has_been_changed"
      ),
      text: this._localize(
        "ui.panel.config.zha.change_channel_dialog.devices_will_rejoin"
      ),
    });

    this._markDirtyStateClean();
    this.closeDialog();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-zha-change-channel": DialogZHAChangeChannel;
  }
}
