import { mdiCheckCircle, mdiCloseCircle, mdiFileUpload } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { computeDeviceNameDisplay } from "../../../../../common/entity/compute_device_name";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-file-upload";
import "../../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../../components/ha-form/types";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/progress/ha-progress-bar";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { apiContext, connectionContext } from "../../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../../data/device/device_registry";
import type {
  ZWaveJSControllerFirmwareUpdateFinishedMessage,
  ZWaveJSFirmwareUpdateProgressMessage,
  ZWaveJSNodeFirmwareUpdateFinishedMessage,
  ZWaveJSNodeStatus,
  ZWaveJSNodeStatusUpdatedMessage,
} from "../../../../../data/zwave_js";
import {
  abortZwaveNodeFirmwareUpdate,
  ControllerFirmwareUpdateStatus,
  fetchZwaveIsNodeFirmwareUpdateInProgress,
  fetchZwaveNodeStatus,
  NodeFirmwareUpdateStatus,
  NodeStatus,
  subscribeZwaveNodeFirmwareUpdate,
  subscribeZwaveNodeStatus,
  uploadFirmwareAndBeginUpdate,
} from "../../../../../data/zwave_js";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../../dialogs/generic/show-dialog-box";
import { DirtyStateProviderMixin } from "../../../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../../../resources/styles";
import type { HomeAssistantConnection } from "../../../../../types";
import type { ZWaveJSUpdateFirmwareNodeDialogParams } from "./show-dialog-zwave_js-update-firmware-node";

const firmwareTargetSchema: HaFormSchema[] = [
  {
    name: "firmware_target",
    type: "integer",
    valueMin: 0,
  },
];

interface FirmwareFormState {
  file?: File;
}

@customElement("dialog-zwave_js-update-firmware-node")
class DialogZWaveJSUpdateFirmwareNode extends DirtyStateProviderMixin<FirmwareFormState>()(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private device?: DeviceRegistryEntry;

  @state() private _uploading = false;

  @state()
  private _updateFinishedMessage?:
    | ZWaveJSNodeFirmwareUpdateFinishedMessage
    | ZWaveJSControllerFirmwareUpdateFinishedMessage;

  @state()
  private _updateProgressMessage?: ZWaveJSFirmwareUpdateProgressMessage;

  @state() private _updateInProgress = false;

  @state() private _firmwareFile?: File;

  @state() private _nodeStatus?: ZWaveJSNodeStatus;

  @state() private _firmwareTarget?: number;

  @state() private _open = false;

  private _subscribedNodeStatus?: Promise<UnsubscribeFunc>;

  private _subscribedNodeFirmwareUpdate?: Promise<UnsubscribeFunc>;

  private _cancelUpload?: () => void;

  private get _deviceName(): string | undefined {
    return this.device
      ? computeDeviceNameDisplay(this.device, this._localize)
      : undefined;
  }

  public showDialog(params: ZWaveJSUpdateFirmwareNodeDialogParams): void {
    this.device = params.device;
    this._open = true;
    this._initDirtyTracking({ type: "shallow" }, { file: undefined });
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribeNodeFirmwareUpdate();
    this._unsubscribeNodeStatus();
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (
      (changedProps.has("device") || changedProps.has("_connection")) &&
      this.device &&
      this._connection
    ) {
      this._fetchData(this.device.id);
      this._subscribeNodeStatus();
    }
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._unsubscribeNodeFirmwareUpdate();
    this._unsubscribeNodeStatus();
    this.device = undefined;
    this._updateProgressMessage = undefined;
    this._updateFinishedMessage = undefined;
    this._firmwareFile = undefined;
    this._nodeStatus = undefined;
    this._firmwareTarget = undefined;
    this._uploading = this._updateInProgress = false;

    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (
      !this.device ||
      !this._nodeStatus ||
      this._updateInProgress === undefined
    ) {
      return nothing;
    }

    const beginFirmwareUpdateHTML = html`<ha-file-upload
        .uploading=${this._uploading}
        .icon=${mdiFileUpload}
        .label=${this._localize(
          "ui.panel.config.zwave_js.update_firmware.upload_firmware"
        )}
        .uploadingLabel=${this._localize(
          "ui.panel.config.zwave_js.update_firmware.uploading",
          { name: this._firmwareFile?.name }
        )}
        .value=${this._firmwareFile}
        @file-picked=${this._uploadFile}
      ></ha-file-upload>
      ${
        this._nodeStatus.is_controller_node
          ? nothing
          : html`<p class=${this._uploading ? "disabled" : ""}>
                ${this._localize(
                  "ui.panel.config.zwave_js.update_firmware.firmware_target_intro"
                )}
              </p>
              <ha-form
                .data=${{ firmware_target: this._firmwareTarget }}
                .schema=${firmwareTargetSchema}
                @value-changed=${this._firmwareTargetChanged}
                .disabled=${this._uploading}
              ></ha-form>`
      } `;

    const status = this._updateFinishedMessage
      ? this._updateFinishedMessage.success
        ? "success"
        : "error"
      : undefined;

    const localizationKeySuffix = this._nodeStatus.is_controller_node
      ? "_controller"
      : "";

    const beginFirmwareUpdateButton = html`
      <ha-button
        slot="primaryAction"
        @click=${this._beginFirmwareUpdate}
        .disabled=${this._firmwareFile === undefined || this._uploading}
      >
        ${this._localize(
          "ui.panel.config.zwave_js.update_firmware.begin_update"
        )}
      </ha-button>
    `;

    const abortFirmwareUpdateButton = this._nodeStatus.is_controller_node
      ? nothing
      : html`
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this._abortFirmwareUpdate}
            variant="danger"
          >
            ${this._localize("ui.panel.config.zwave_js.update_firmware.abort")}
          </ha-button>
        `;

    const closeButton = html`
      <ha-button slot="primaryAction" @click=${this.closeDialog}>
        ${this._localize("ui.common.close")}
      </ha-button>
    `;

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          "ui.panel.config.zwave_js.update_firmware.title"
        )}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        ${
          !this._updateProgressMessage && !this._updateFinishedMessage
            ? !this._updateInProgress
              ? html`
                  <p class=${this._uploading ? "disabled" : ""}>
                    ${this._localize(
                      `ui.panel.config.zwave_js.update_firmware.introduction${localizationKeySuffix}`,
                      {
                        device: html`<strong>${this._deviceName}</strong>`,
                      }
                    )}
                  </p>
                  ${beginFirmwareUpdateHTML}
                  ${
                    this._uploading &&
                    this._nodeStatus.status === NodeStatus.Asleep
                      ? html`<p class="wakeup">
                          ${this._localize(
                            "ui.panel.config.zwave_js.update_firmware.device_asleep"
                          )}
                        </p>`
                      : nothing
                  }
                `
              : html`
                  <p>
                    ${
                      this._nodeStatus.status === NodeStatus.Asleep
                        ? this._localize(
                            "ui.panel.config.zwave_js.update_firmware.queued",
                            {
                              device: html`<strong
                                >${this._deviceName}</strong
                              >`,
                            }
                          )
                        : this._localize(
                            "ui.panel.config.zwave_js.update_firmware.awake",
                            {
                              device: html`<strong
                                >${this._deviceName}</strong
                              >`,
                            }
                          )
                    }
                  </p>
                  <p>
                    ${
                      this._nodeStatus.status === NodeStatus.Asleep
                        ? this._localize(
                            "ui.panel.config.zwave_js.update_firmware.close_queued",
                            {
                              device: html`<strong
                                >${this._deviceName}</strong
                              >`,
                            }
                          )
                        : this._localize(
                            "ui.panel.config.zwave_js.update_firmware.close",
                            {
                              device: html`<strong
                                >${this._deviceName}</strong
                              >`,
                            }
                          )
                    }
                  </p>
                `
            : this._updateProgressMessage && !this._updateFinishedMessage
              ? html`
                  <p>
                    ${this._localize(
                      "ui.panel.config.zwave_js.update_firmware.in_progress",
                      {
                        device: html`<strong>${this._deviceName}</strong>`,
                        progress: (
                          (this._updateProgressMessage.sent_fragments * 100) /
                          this._updateProgressMessage.total_fragments
                        ).toFixed(2),
                      }
                    )}
                  </p>
                  <ha-progress-bar
                    loading
                    .value=${
                      (this._updateProgressMessage.sent_fragments /
                        this._updateProgressMessage.total_fragments) *
                      100
                    }
                  ></ha-progress-bar>
                  <p>
                    ${this._localize(
                      "ui.panel.config.zwave_js.update_firmware.close",
                      {
                        device: html`<strong>${this._deviceName}</strong>`,
                      }
                    )}
                  </p>
                `
              : html`
                  <div class="flex-container">
                    <ha-svg-icon
                      .path=${
                        this._updateFinishedMessage!.success
                          ? mdiCheckCircle
                          : mdiCloseCircle
                      }
                      .class=${status}
                    ></ha-svg-icon>
                    <div class="status">
                      <p>
                        ${this._localize(
                          `ui.panel.config.zwave_js.update_firmware.finished_status.${status}`,
                          {
                            device: html`<strong>${this._deviceName}</strong>`,
                            message: this._localize(
                              `ui.panel.config.zwave_js.update_firmware.finished_status.${
                                this._nodeStatus.is_controller_node
                                  ? ControllerFirmwareUpdateStatus[
                                      this._updateFinishedMessage!.status
                                    ]
                                  : NodeFirmwareUpdateStatus[
                                      this._updateFinishedMessage!.status
                                    ]
                              }`
                            ),
                          }
                        )}
                      </p>
                    </div>
                  </div>
                  ${
                    this._updateFinishedMessage!.success
                      ? html`<p>
                          ${this._localize(
                            `ui.panel.config.zwave_js.update_firmware.finished_status.done${localizationKeySuffix}`
                          )}
                        </p>`
                      : html`<p>
                            ${this._localize(
                              "ui.panel.config.zwave_js.update_firmware.finished_status.try_again"
                            )}
                          </p>
                          ${beginFirmwareUpdateHTML}`
                  }
                `
        }
        <ha-dialog-footer slot="footer">
          ${
            !this._updateProgressMessage && !this._updateFinishedMessage
              ? !this._updateInProgress
                ? html`
                    ${this._uploading ? abortFirmwareUpdateButton : nothing}
                    ${beginFirmwareUpdateButton}
                  `
                : html` ${abortFirmwareUpdateButton} ${closeButton} `
              : this._updateProgressMessage && !this._updateFinishedMessage
                ? html` ${abortFirmwareUpdateButton} ${closeButton} `
                : this._updateFinishedMessage!.success
                  ? html` ${closeButton} `
                  : html` ${beginFirmwareUpdateButton} `
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private async _fetchData(deviceId: string): Promise<void> {
    const [nodeStatus, updateInProgress] = await Promise.all([
      fetchZwaveNodeStatus(this._api.callWS, deviceId),
      fetchZwaveIsNodeFirmwareUpdateInProgress(this._api.callWS, deviceId),
    ]);
    if (this.device?.id !== deviceId) {
      return;
    }
    this._nodeStatus = nodeStatus;
    this._updateInProgress = updateInProgress;
    if (this._updateInProgress) {
      this._subscribeNodeFirmwareUpdate();
    }
  }

  private async _beginFirmwareUpdate(): Promise<void> {
    this._uploading = true;
    this._markDirtyStateClean();
    this._updateProgressMessage = this._updateFinishedMessage = undefined;
    try {
      this._subscribeNodeFirmwareUpdate();
      await new Promise<void>((resolve, reject) => {
        const abortController = new AbortController();
        this._cancelUpload = () => {
          this._cancelUpload = undefined;
          abortController.abort();
          resolve();
        };
        uploadFirmwareAndBeginUpdate(
          this._api.fetchWithAuth,
          this.device!.id,
          this._firmwareFile!,
          this._firmwareTarget,
          abortController.signal
        )
          .then(() => this._cancelUpload?.())
          .catch(reject);
      });
      this._updateInProgress = true;
    } catch (err: any) {
      this._unsubscribeNodeFirmwareUpdate();
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.zwave_js.update_firmware.upload_failed"
        ),
        text: err.message,
        confirmText: this._localize("ui.common.close"),
      });
    } finally {
      this._uploading = false;
    }
  }

  private async _abortFirmwareUpdate(): Promise<void> {
    if (
      await showConfirmationDialog(this, {
        text: this._localize(
          "ui.panel.config.zwave_js.update_firmware.confirm_abort",
          {
            device: html`<strong>${this._deviceName}</strong>`,
          }
        ),
        dismissText: this._localize("ui.common.no"),
        confirmText: this._localize("ui.common.yes"),
      })
    ) {
      this._cancelUpload?.();
      this._unsubscribeNodeFirmwareUpdate();
      try {
        await abortZwaveNodeFirmwareUpdate(this._api.callWS, this.device!.id);
      } catch (err: any) {
        showAlertDialog(this, {
          title: this._localize(
            "ui.panel.config.zwave_js.update_firmware.abort_failed"
          ),
          text: err.message,
          confirmText: this._localize("ui.common.close"),
        });
      }
      this._firmwareFile = undefined;
      this._updateFinishedMessage = undefined;
      this._updateProgressMessage = undefined;
      this._updateInProgress = false;
      this._uploading = false;
      this._initDirtyTracking({ type: "shallow" }, { file: undefined });
    }
  }

  private _subscribeNodeStatus(): void {
    if (!this._connection || !this.device || this._subscribedNodeStatus) {
      return;
    }
    this._subscribedNodeStatus = subscribeZwaveNodeStatus(
      this._connection,
      this.device.id,
      (message: ZWaveJSNodeStatusUpdatedMessage) => {
        if (this._nodeStatus) {
          this._nodeStatus = { ...this._nodeStatus, status: message.status };
        }
      }
    );
  }

  private _unsubscribeNodeStatus(): void {
    if (!this._subscribedNodeStatus) {
      return;
    }
    this._subscribedNodeStatus.then((unsub) => unsub());
    this._subscribedNodeStatus = undefined;
  }

  private _subscribeNodeFirmwareUpdate(): void {
    if (
      !this._connection ||
      !this.device ||
      this._subscribedNodeFirmwareUpdate
    ) {
      return;
    }
    this._subscribedNodeFirmwareUpdate = subscribeZwaveNodeFirmwareUpdate(
      this._connection,
      this.device.id,
      (
        message:
          | ZWaveJSFirmwareUpdateProgressMessage
          | ZWaveJSControllerFirmwareUpdateFinishedMessage
          | ZWaveJSNodeFirmwareUpdateFinishedMessage
      ) => {
        if (message.event === "firmware update progress") {
          if (!this._updateFinishedMessage) {
            this._updateProgressMessage = message;
          }
        } else {
          this._unsubscribeNodeFirmwareUpdate();
          this._updateProgressMessage = undefined;
          this._updateInProgress = false;
          this._updateFinishedMessage = message;
        }
      }
    );
  }

  private _unsubscribeNodeFirmwareUpdate(): void {
    if (!this._subscribedNodeFirmwareUpdate) {
      return;
    }
    this._subscribedNodeFirmwareUpdate.then((unsub) => unsub());
    this._subscribedNodeFirmwareUpdate = undefined;
  }

  private async _firmwareTargetChanged(ev) {
    this._firmwareTarget = ev.detail.value.firmware_target;
  }

  private async _uploadFile(ev) {
    this._firmwareFile = ev.detail.files[0];
    this._updateDirtyState({ file: this._firmwareFile });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        .success {
          color: var(--success-color);
        }

        .error {
          color: var(--error-color);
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

        p.disabled {
          color: var(--disabled-text-color);
        }

        p.wakeup {
          color: var(--warning-color);
          font-weight: var(--ha-font-weight-bold);
          margin-top: 24px;
          margin-bottom: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-zwave_js-update-firmware-node": DialogZWaveJSUpdateFirmwareNode;
  }
}
