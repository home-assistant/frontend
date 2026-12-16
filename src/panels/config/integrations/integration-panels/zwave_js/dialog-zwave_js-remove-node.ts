import { mdiClose } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import { fireEvent } from "../../../../../common/dom/fire_event";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-icon-next";
import "../../../../../components/ha-markdown";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-dialog";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-base";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import {
  apiContext,
  connectionContext,
  devicesContext,
} from "../../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../../data/device/device_registry";
import {
  fetchZwaveNodeMetadata,
  fetchZwaveNodeStatus,
  NodeStatus,
  removeFailedZwaveNode,
  stopZwaveExclusion,
} from "../../../../../data/zwave_js";
import type { ZwaveJSNodeMetadata } from "../../../../../data/zwave_js";
import { haStyleDialog } from "../../../../../resources/styles";
import type { HomeAssistantConnection } from "../../../../../types";
import type { ZWaveJSRemoveNodeDialogParams } from "./show-dialog-zwave_js-remove-node";

const EXCLUSION_TIMEOUT_SECONDS = 120;

export interface ZWaveJSRemovedNode {
  node_id: number;
  manufacturer: string;
  label: string;
}

@customElement("dialog-zwave_js-remove-node")
class DialogZWaveJSRemoveNode extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _entryId?: string;

  @state() private _deviceId?: string;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  @transform<
    ContextType<typeof devicesContext>,
    DeviceRegistryEntry | undefined
  >({
    transformer: function (this: DialogZWaveJSRemoveNode, devices) {
      return this._deviceId ? devices?.[this._deviceId] : undefined;
    },
    watch: ["_deviceId"],
  })
  private _device?: DeviceRegistryEntry;

  private _pendingStart?: { skipConfirmation?: boolean };

  @state() private _step:
    | "start"
    | "start_exclusion"
    | "start_removal"
    | "exclusion"
    | "remove"
    | "finished"
    | "failed"
    | "timeout" = "start";

  @state() private _node?: ZWaveJSRemovedNode;

  @state() private _metadata?: ZwaveJSNodeMetadata;

  @state() private _onClose?: () => void;

  private _removeNodeTimeoutHandle?: number;

  private _subscribed?: Promise<UnsubscribeFunc | undefined>;

  @state() private _error?: string;

  @state() private _open = false;

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  public showDialog(params: ZWaveJSRemoveNodeDialogParams): void {
    this._entryId = params.entryId;
    this._deviceId = params.deviceId;
    this._onClose = params.onClose;
    this._metadata = undefined;
    this._pendingStart = { skipConfirmation: params.skipConfirmation };
    this._open = true;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (this._pendingStart && this._connection) {
      const { skipConfirmation } = this._pendingStart;
      this._pendingStart = undefined;
      this._start(skipConfirmation);
    }
  }

  private async _start(skipConfirmation?: boolean): Promise<void> {
    if (this._deviceId) {
      const requestedDeviceId = this._deviceId;
      const nodeStatus = await fetchZwaveNodeStatus(
        this._api.callWS,
        requestedDeviceId
      );
      if (this._deviceId !== requestedDeviceId) {
        return;
      }
      this._step =
        nodeStatus.status === NodeStatus.Dead ? "start_removal" : "start";
      if (nodeStatus.status !== NodeStatus.Dead) {
        fetchZwaveNodeMetadata(this._api.callWS, requestedDeviceId).then(
          (metadata) => {
            if (this._deviceId === requestedDeviceId) {
              this._metadata = metadata;
            }
          },
          () => {
            // instructions are supplemental — ignore fetch errors
          }
        );
      }
    } else if (skipConfirmation) {
      this._startExclusion();
    } else {
      this._step = "start_exclusion";
    }
  }

  protected render() {
    if (!this._entryId) {
      return nothing;
    }

    const dialogTitle = this._localize(
      this._deviceId
        ? "ui.panel.config.zwave_js.remove_node.title"
        : "ui.panel.config.zwave_js.common.remove_node"
    );

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${dialogTitle}
        prevent-scrim-close
        @closed=${this.handleDialogClosed}
      >
        <ha-icon-button
          slot="headerNavigationIcon"
          .path=${mdiClose}
          @click=${this.closeDialog}
          .label=${this._localize("ui.common.close")}
        ></ha-icon-button>
        <div class="content">${this._renderStepContent()}</div>
        ${
          this._step === "start"
            ? nothing
            : html`<ha-dialog-footer slot="footer">
                ${this._renderAction()}
              </ha-dialog-footer>`
        }
      </ha-dialog>
    `;
  }

  private _renderStepContent(): TemplateResult {
    if (this._step === "start") {
      return html`
        <p>
          ${this._localize("ui.panel.config.zwave_js.remove_node.introduction")}
        </p>
        <ha-list-base class="menu-options">
          <ha-list-item-button
            .headline=${this._localize(
              "ui.panel.config.zwave_js.remove_node.menu_exclude_device"
            )}
            @click=${this._startExclusion}
          >
            <ha-icon-next slot="end"></ha-icon-next>
          </ha-list-item-button>
          <ha-list-item-button
            .headline=${this._localize(
              "ui.panel.config.zwave_js.remove_node.menu_remove_device"
            )}
            @click=${this._startRemoval}
          >
            <ha-icon-next slot="end"></ha-icon-next>
          </ha-list-item-button>
        </ha-list-base>
      `;
    }

    if (this._step === "start_removal") {
      return html`
        <p>
          ${this._localize(
            "ui.panel.config.zwave_js.remove_node.failed_node_intro",
            { name: this._device!.name_by_user || this._device!.name }
          )}
        </p>
      `;
    }

    if (this._step === "start_exclusion") {
      return html`
        <p>
          ${this._localize(
            "ui.panel.config.zwave_js.remove_node.exclusion_intro"
          )}
        </p>
      `;
    }

    if (this._step === "exclusion") {
      const exclusion = this._metadata?.exclusion?.trim();
      return html`
        <ha-spinner></ha-spinner>
        <div>
          <p>
            <b
              >${this._localize(
                "ui.panel.config.zwave_js.remove_node.ready_to_remove"
              )}</b
            >
            ${this._localize(
              "ui.panel.config.zwave_js.remove_node.trigger_device_exclusion"
            )}
          </p>
          ${
            exclusion
              ? html`<ha-markdown breaks .content=${exclusion}></ha-markdown>`
              : html`<p>
                  ${this._localize(
                    "ui.panel.config.zwave_js.remove_node.follow_device_instructions"
                  )}
                </p>`
          }
        </div>
      `;
    }

    if (this._step === "remove") {
      return html`
        <ha-spinner></ha-spinner>
        <div>
          <p>
            ${this._localize(
              "ui.panel.config.zwave_js.remove_node.removing_device"
            )}
          </p>
        </div>
      `;
    }

    if (this._step === "finished") {
      return html`<p>
        ${this._localize(
          "ui.panel.config.zwave_js.remove_node.exclusion_finished",
          { id: html`<b>${this._node!.node_id}</b>` }
        )}
      </p>`;
    }

    // failed
    return html`
      <p>
        ${this._localize(
          "ui.panel.config.zwave_js.remove_node.exclusion_failed"
        )}
      </p>
      ${
        this._error
          ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
          : nothing
      }
    `;
  }

  private _renderAction() {
    if (this._step === "start") {
      return nothing;
    }

    if (this._step === "start_removal") {
      return html`
        <ha-button
          appearance="plain"
          slot="secondaryAction"
          @click=${this.closeDialog}
        >
          ${this._localize("ui.common.cancel")}
        </ha-button>
        <ha-button
          slot="primaryAction"
          @click=${this._startRemoval}
          destructive
        >
          ${this._localize("ui.common.remove")}
        </ha-button>
      `;
    }

    if (this._step === "start_exclusion") {
      return html`
        <ha-button
          appearance="plain"
          slot="secondaryAction"
          @click=${this.closeDialog}
        >
          ${this._localize("ui.common.cancel")}
        </ha-button>
        <ha-button
          slot="primaryAction"
          @click=${this._startExclusion}
          destructive
        >
          ${this._localize(
            "ui.panel.config.zwave_js.remove_node.start_exclusion"
          )}
        </ha-button>
      `;
    }

    return html`
      <ha-button slot="primaryAction" @click=${this.closeDialog}>
        ${this._localize(
          this._step === "exclusion"
            ? "ui.panel.config.zwave_js.remove_node.cancel_exclusion"
            : "ui.common.close"
        )}
      </ha-button>
    `;
  }

  private _startExclusion() {
    this._subscribed = this._connection!.subscribeMessage(this._handleMessage, {
      type: "zwave_js/remove_node",
      entry_id: this._entryId,
    }).catch((err) => {
      this._step = "failed";
      this._error = err.message;
      return undefined;
    });
    this._step = "exclusion";
    this._removeNodeTimeoutHandle = window.setTimeout(() => {
      this._unsubscribe();
      this._step = "timeout";
    }, EXCLUSION_TIMEOUT_SECONDS * 1000);
  }

  private _startRemoval() {
    this._subscribed = removeFailedZwaveNode(
      this._connection!,
      this._deviceId!,
      this._handleMessage
    ).catch((err) => {
      this._step = "failed";
      this._error = err.message;
      return undefined;
    });
    this._step = "remove";
  }

  private _handleMessage = (message: any) => {
    if (message.event === "exclusion failed") {
      this._unsubscribe();
      this._step = "failed";
    }
    if (message.event === "exclusion stopped") {
      this._step = "remove";
    }
    if (message.event === "node removed") {
      this._step = "finished";
      this._node = message.node;
      this._unsubscribe();
    }
  };

  private _stopExclusion(): void {
    try {
      stopZwaveExclusion(this._api.callWS, this._entryId!);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(err);
    }
  }

  private _unsubscribe = () => {
    if (this._subscribed) {
      this._subscribed.then((unsub) => unsub && unsub());
      this._subscribed = undefined;
    }
    if (this._step === "exclusion" && this._entryId) {
      this._stopExclusion();
    }
    if (this._removeNodeTimeoutHandle) {
      clearTimeout(this._removeNodeTimeoutHandle);
    }
  };

  public closeDialog(): void {
    if (this._open) {
      this._open = false;
      return;
    }
    this.handleDialogClosed();
  }

  public handleDialogClosed(): void {
    this._unsubscribe();
    this._pendingStart = undefined;
    this._entryId = undefined;
    this._deviceId = undefined;
    this._metadata = undefined;
    this._step = "start";
    this._open = false;
    if (this._onClose) {
      this._onClose();
    }
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        .content {
          display: flex;
          align-items: stretch;
          flex-direction: column;
          gap: var(--ha-space-4);
          text-align: start;
        }

        .content ha-spinner {
          padding: 32px 0;
        }

        .content p {
          color: var(--secondary-text-color);
        }

        .content ha-markdown {
          color: var(--secondary-text-color);
        }

        ha-alert {
          width: 100%;
        }

        .menu-options {
          align-self: stretch;
        }

        ha-list-item-button {
          --ha-row-item-padding-inline: var(--ha-space-2);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-zwave_js-remove-node": DialogZWaveJSRemoveNode;
  }
}
