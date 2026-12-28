import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-select";
import type { HaSelectSelectEvent } from "../../../components/ha-select";
import "../../../components/ha-spinner";
import { apiContext, connectionContext } from "../../../data/context";
import {
  extractApiErrorMessage,
  ignoreSupervisorError,
} from "../../../data/hassio/common";
import type {
  DatadiskList,
  HassioHassOSInfo,
  HassioHostInfo,
} from "../../../data/hassio/host";
import {
  fetchHassioHassOsInfo,
  listDatadisks,
  moveDatadisk,
} from "../../../data/hassio/host";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../resources/styles";
import { bytesToString } from "../../../util/bytes-to-string";
import type { MoveDatadiskDialogParams } from "./show-dialog-move-datadisk";

interface MoveDatadiskFormState {
  selectedDevice: string | undefined;
}

const calculateMoveTime = memoizeOne((hostInfo: HassioHostInfo): number => {
  // Assume a speed of 30 MB/s.
  const moveTime = (hostInfo.disk_used * 1000) / 60 / 30;
  const rebootTime = ((hostInfo.startup_time ?? 0) * 4) / 60;
  return Math.ceil((moveTime + rebootTime) / 10) * 10;
});

@customElement("dialog-move-datadisk")
class MoveDatadiskDialog extends DirtyStateProviderMixin<MoveDatadiskFormState>()(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state() private _hostInfo?: HassioHostInfo;

  @state() private _selectedDevice?: string;

  @state() private _disks?: DatadiskList["disks"];

  @state() private _osInfo?: HassioHassOSInfo;

  @state() private _moving = false;

  @state() private _open = false;

  public showDialog(dialogParams: MoveDatadiskDialogParams): void {
    this._hostInfo = dialogParams.hostInfo;
    this._open = true;
    this._initDirtyTracking(
      { type: "deep" },
      {
        selectedDevice: this._selectedDevice,
      }
    );
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_open") && this._open) {
      this._loadDisks();
    }
  }

  private async _loadDisks(): Promise<void> {
    try {
      this._osInfo = await fetchHassioHassOsInfo(this._api.callWS);

      const data = await listDatadisks(this._api.callWS);
      if (data.devices.length > 0) {
        this._disks = data.disks;
      } else {
        this.closeDialog();
        await showAlertDialog(this, {
          title: this._localize(
            "ui.panel.config.storage.datadisk.no_devices_title"
          ),
          text: this._localize(
            "ui.panel.config.storage.datadisk.no_devices_text"
          ),
        });
      }
    } catch (err: any) {
      this.closeDialog();
      await showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.hardware.system_hardware.failed_to_get"
        ),
        text: extractApiErrorMessage(err, this._localize),
      });
    }
  }

  public closeDialog(): void {
    this._open = false;
    if (!this._hostInfo || !this._osInfo || !this._disks) {
      this._dialogClosed();
    }
  }

  private _dialogClosed(): void {
    this._open = false;
    this._selectedDevice = undefined;
    this._disks = undefined;
    this._moving = false;
    this._hostInfo = undefined;
    this._osInfo = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._hostInfo || !this._osInfo || !this._disks) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${
          this._moving
            ? this._localize("ui.panel.config.storage.datadisk.moving")
            : this._localize("ui.panel.config.storage.datadisk.title")
        }
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        ${
          this._moving
            ? html`
                <ha-spinner
                  .accessibleLabel=${this._localize(
                    "ui.panel.config.storage.datadisk.moving"
                  )}
                  size="large"
                ></ha-spinner>
                <p class="progress-text">
                  ${this._localize(
                    "ui.panel.config.storage.datadisk.moving_desc"
                  )}
                </p>
              `
            : html`
                ${this._localize(
                  "ui.panel.config.storage.datadisk.description",
                  {
                    current_path: this._osInfo.data_disk ?? "",
                    time: calculateMoveTime(this._hostInfo),
                  }
                )}
                <br /><br />

                <ha-select
                  autofocus
                  .label=${this._localize(
                    "ui.panel.config.storage.datadisk.select_device"
                  )}
                  .value=${this._selectedDevice}
                  @selected=${this._selectDevice}
                  .options=${this._disks.map((disk) => ({
                    value: disk.id,
                    label: `${disk.vendor} ${disk.model}`,
                    secondary: this._localize(
                      "ui.panel.config.storage.datadisk.extra_information",
                      {
                        size: bytesToString(disk.size),
                        serial: disk.serial,
                      }
                    ),
                  }))}
                ></ha-select>
              `
        }
        ${
          this._moving
            ? nothing
            : html`
                <ha-dialog-footer slot="footer">
                  <ha-button
                    slot="secondaryAction"
                    appearance="plain"
                    @click=${this.closeDialog}
                  >
                    ${this._localize("ui.panel.config.storage.datadisk.cancel")}
                  </ha-button>
                  <ha-button
                    .disabled=${!this._selectedDevice}
                    slot="primaryAction"
                    @click=${this._moveDatadisk}
                  >
                    ${this._localize("ui.panel.config.storage.datadisk.move")}
                  </ha-button>
                </ha-dialog-footer>
              `
        }
      </ha-dialog>
    `;
  }

  private _selectDevice(ev: HaSelectSelectEvent): void {
    this._selectedDevice = ev.detail.value;
    this._updateDirtyState({ selectedDevice: this._selectedDevice });
  }

  private async _moveDatadisk() {
    this._moving = true;
    try {
      await moveDatadisk(this._api.callWS, this._selectedDevice!);
    } catch (err: any) {
      if (
        this._connection.connection.connected &&
        !ignoreSupervisorError(err)
      ) {
        showAlertDialog(this, {
          title: this._localize(
            "ui.panel.config.storage.datadisk.failed_to_move"
          ),
          text: extractApiErrorMessage(err, this._localize),
        });
      }
    } finally {
      this.closeDialog();
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-select {
          width: 100%;
        }
        ha-spinner {
          display: block;
          margin: 32px auto;
        }

        .progress-text {
          text-align: center;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-move-datadisk": MoveDatadiskDialog;
  }
}
