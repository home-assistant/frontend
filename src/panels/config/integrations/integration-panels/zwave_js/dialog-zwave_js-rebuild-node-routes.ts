import { mdiCheckCircle, mdiCloseCircle, mdiStethoscope } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { Connection } from "home-assistant-js-websocket";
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
import "../../../../../components/ha-spinner";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { apiContext, connectionContext } from "../../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../../data/device/device_registry";
import type { ZWaveJSNetwork } from "../../../../../data/zwave_js";
import {
  fetchZwaveNetworkStatus,
  rebuildZwaveNodeRoutes,
} from "../../../../../data/zwave_js";
import { haStyleDialog } from "../../../../../resources/styles";
import type { HomeAssistantConnection } from "../../../../../types";
import type { ZWaveJSRebuildNodeRoutesDialogParams } from "./show-dialog-zwave_js-rebuild-node-routes";

@customElement("dialog-zwave_js-rebuild-node-routes")
class DialogZWaveJSRebuildNodeRoutes extends LitElement {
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

  @state() private _status?: string;

  @state() private _error?: string;

  @state() private _open = false;

  public showDialog(params: ZWaveJSRebuildNodeRoutesDialogParams): void {
    this.device = params.device;
    this._open = true;
  }

  public closeDialog(): void {
    this._open = false;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (
      (changedProps.has("device") || changedProps.has("_connection")) &&
      this.device &&
      this._connection
    ) {
      this._fetchData(this._connection, this.device.id);
    }
  }

  private _dialogClosed(): void {
    this._status = undefined;
    this.device = undefined;
    this._error = undefined;

    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this.device) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          "ui.panel.config.zwave_js.rebuild_node_routes.title"
        )}
        @closed=${this._dialogClosed}
      >
        ${
          !this._status
            ? html`
                <div class="flex-container">
                  <ha-svg-icon
                    .path=${mdiStethoscope}
                    class="introduction"
                  ></ha-svg-icon>
                  <div class="status">
                    <p>
                      ${this._localize(
                        "ui.panel.config.zwave_js.rebuild_node_routes.introduction",
                        {
                          device: html`<em>
                            ${computeDeviceNameDisplay(this.device, this._localize)}
                          </em>`,
                        }
                      )}
                    </p>
                  </div>
                </div>
                <p>
                  <em>
                    ${this._localize(
                      "ui.panel.config.zwave_js.rebuild_node_routes.traffic_warning"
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
                  <ha-spinner></ha-spinner>
                  <div class="status">
                    <p>
                      ${this._localize(
                        "ui.panel.config.zwave_js.rebuild_node_routes.in_progress",
                        {
                          device: html`<em>
                            ${computeDeviceNameDisplay(this.device, this._localize)}
                          </em>`,
                        }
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
                      ${this._localize(
                        "ui.panel.config.zwave_js.rebuild_node_routes.rebuilding_routes_failed",
                        {
                          device: html`<em
                            >${computeDeviceNameDisplay(this.device, this._localize)}</em
                          >`,
                        }
                      )}
                    </p>
                    <p>
                      ${
                        this._error
                          ? html` <em>${this._error}</em> `
                          : `
                  ${this._localize(
                    "ui.panel.config.zwave_js.rebuild_node_routes.rebuilding_routes_failed_check_logs"
                  )}
                  `
                      }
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
                      ${this._localize(
                        "ui.panel.config.zwave_js.rebuild_node_routes.rebuilding_routes_complete",
                        {
                          device: html`<em>
                            ${computeDeviceNameDisplay(this.device, this._localize)}
                          </em>`,
                        }
                      )}
                    </p>
                  </div>
                </div>
              `
            : ``
        }
        ${
          this._status === "rebuilding-routes"
            ? html`
                <div class="flex-container">
                  <ha-svg-icon
                    .path=${mdiCloseCircle}
                    class="failed"
                  ></ha-svg-icon>
                  <div class="status">
                    <p>
                      ${this._localize(
                        "ui.panel.config.zwave_js.rebuild_node_routes.routes_rebuild_in_progress"
                      )}
                    </p>
                  </div>
                </div>
              `
            : ``
        }
        <ha-dialog-footer slot="footer">
          ${
            !this._status
              ? html`
                  <ha-button
                    slot="primaryAction"
                    @click=${this._startRebuildingRoutes}
                  >
                    ${this._localize(
                      "ui.panel.config.zwave_js.rebuild_node_routes.start_rebuilding_routes"
                    )}
                  </ha-button>
                `
              : html`
                  <ha-button slot="primaryAction" @click=${this.closeDialog}>
                    ${this._localize("ui.common.close")}
                  </ha-button>
                `
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private async _fetchData(
    connection: Connection,
    deviceId: string
  ): Promise<void> {
    const network: ZWaveJSNetwork = await fetchZwaveNetworkStatus(connection, {
      device_id: deviceId,
    });
    if (
      this.device?.id === deviceId &&
      network.controller.is_rebuilding_routes
    ) {
      this._status = "rebuilding-routes";
    }
  }

  private async _startRebuildingRoutes(): Promise<void> {
    this._status = "started";
    try {
      this._status = (await rebuildZwaveNodeRoutes(
        this._api.callWS,
        this.device!.id
      ))
        ? "finished"
        : "failed";
    } catch (err: any) {
      this._error = err.message;
      this._status = "failed";
    }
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

        ha-svg-icon {
          width: 68px;
          height: 48px;
        }

        ha-svg-icon.introduction {
          color: var(--primary-color);
        }

        .flex-container ha-svg-icon,
        .flex-container ha-spinner {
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
    "dialog-zwave_js-rebuild-node-routes": DialogZWaveJSRebuildNodeRoutes;
  }
}
