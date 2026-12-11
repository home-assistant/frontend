import type { ContextType } from "@lit/context";
import { mdiCheckCircle, mdiCloseCircle, mdiRefresh } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import type { HASSDomEvent } from "../../../../../common/dom/fire_event";
import { computeDeviceNameDisplay } from "../../../../../common/entity/compute_device_name";
import { caseInsensitiveStringCompare } from "../../../../../common/string/compare";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-select";
import type { HaSelectOption } from "../../../../../components/ha-select";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-svg-icon";
import {
  connectionContext,
  internationalizationContext,
} from "../../../../../data/context";
import type { ZWaveJSNodeCapabilities } from "../../../../../data/zwave_js";
import {
  fetchZwaveNodeCapabilities,
  refreshZwaveNodeCCValues,
  refreshZwaveNodeValues,
} from "../../../../../data/zwave_js";
import { DialogMixin } from "../../../../../dialogs/dialog-mixin";
import { haStyleDialog } from "../../../../../resources/styles";
import type { ZWaveJSRefreshNodeValuesDialogParams } from "./show-dialog-zwave_js-refresh-node-values";

const ALL_VALUES = "all";

@customElement("dialog-zwave_js-refresh-node-values")
class DialogZWaveJSRefreshNodeValues extends DialogMixin<ZWaveJSRefreshNodeValuesDialogParams>(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state() private _capabilities?: ZWaveJSNodeCapabilities;

  @state() private _commandClass: string | number = ALL_VALUES;

  @state() private _status?: "started" | "finished" | "failed";

  @state() private _error?: string;

  public connectedCallback(): void {
    super.connectedCallback();
    this._fetchCapabilities();
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }

    const device = html`<em
      >${computeDeviceNameDisplay(this.params.device, this._i18n.localize)}</em
    >`;

    return html`
      <ha-dialog
        open
        width="small"
        header-title=${this._i18n.localize(
          "ui.panel.config.zwave_js.refresh_node_values.title"
        )}
      >
        ${
          !this._status
            ? html`
                <div class="flex-container">
                  <ha-svg-icon
                    .path=${mdiRefresh}
                    class="introduction"
                  ></ha-svg-icon>
                  <p>
                    ${this._i18n.localize(
                      "ui.panel.config.zwave_js.refresh_node_values.introduction",
                      { device }
                    )}
                  </p>
                </div>
                <ha-select
                  .label=${this._i18n.localize(
                    "ui.panel.config.zwave_js.refresh_node_values.values_to_refresh"
                  )}
                  .options=${this._options(
                    this._capabilities,
                    this._i18n.localize(
                      "ui.panel.config.zwave_js.refresh_node_values.all_values"
                    ),
                    this._i18n.locale.language
                  )}
                  .value=${this._commandClass}
                  @selected=${this._commandClassSelected}
                ></ha-select>
                <p>
                  <em>
                    ${this._i18n.localize(
                      "ui.panel.config.zwave_js.refresh_node_values.battery_device_warning"
                    )}
                  </em>
                </p>
              `
            : nothing
        }
        ${
          this._status === "started"
            ? html`
                <div class="flex-container">
                  <ha-spinner></ha-spinner>
                  <div>
                    <p>
                      ${this._i18n.localize(
                        "ui.panel.config.zwave_js.refresh_node_values.in_progress",
                        { device }
                      )}
                    </p>
                    <p>
                      ${this._i18n.localize(
                        "ui.panel.config.zwave_js.refresh_node_values.run_in_background"
                      )}
                    </p>
                  </div>
                </div>
              `
            : nothing
        }
        ${
          this._status === "failed"
            ? html`
                <div class="flex-container">
                  <ha-svg-icon
                    .path=${mdiCloseCircle}
                    class="failed"
                  ></ha-svg-icon>
                  <div>
                    <p>
                      ${this._i18n.localize(
                        "ui.panel.config.zwave_js.refresh_node_values.refresh_failed",
                        { device }
                      )}
                    </p>
                    ${this._error ? html`<p><em>${this._error}</em></p>` : nothing}
                  </div>
                </div>
              `
            : nothing
        }
        ${
          this._status === "finished"
            ? html`
                <div class="flex-container">
                  <ha-svg-icon
                    .path=${mdiCheckCircle}
                    class="success"
                  ></ha-svg-icon>
                  <p>
                    ${this._i18n.localize(
                      "ui.panel.config.zwave_js.refresh_node_values.refresh_complete",
                      { device }
                    )}
                  </p>
                </div>
              `
            : nothing
        }
        <ha-dialog-footer slot="footer">
          ${
            !this._status
              ? html`
                  <ha-button
                    slot="secondaryAction"
                    appearance="plain"
                    @click=${this.closeDialog}
                  >
                    ${this._i18n.localize("ui.common.cancel")}
                  </ha-button>
                  <ha-button slot="primaryAction" @click=${this._refresh}>
                    ${this._i18n.localize(
                      "ui.panel.config.zwave_js.refresh_node_values.start_refresh"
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

  // One option per command class, even when several endpoints support it
  private _options = memoizeOne(
    (
      capabilities: ZWaveJSNodeCapabilities | undefined,
      allValuesLabel: string,
      language: string
    ): HaSelectOption[] => {
      const commandClasses = new Map<number, string>();
      for (const endpointCommandClasses of Object.values(capabilities ?? {})) {
        for (const commandClass of endpointCommandClasses) {
          commandClasses.set(commandClass.id, commandClass.name);
        }
      }
      return [
        { value: ALL_VALUES, label: allValuesLabel },
        ...[...commandClasses.entries()]
          .sort(([, nameA], [, nameB]) =>
            caseInsensitiveStringCompare(nameA, nameB, language)
          )
          .map(([id, name]) => ({ value: id, label: name })),
      ];
    }
  );

  private async _fetchCapabilities(): Promise<void> {
    if (!this.params) {
      return;
    }
    this._capabilities = await fetchZwaveNodeCapabilities(
      this._connection.connection,
      this.params.device.id
    );
  }

  private _commandClassSelected(
    ev: HASSDomEvent<{ value: string | number | undefined }>
  ): void {
    this._commandClass = ev.detail.value ?? ALL_VALUES;
  }

  private async _refresh(): Promise<void> {
    const deviceId = this.params!.device.id;
    this._status = "started";
    try {
      await (this._commandClass === ALL_VALUES
        ? refreshZwaveNodeValues(this._connection.connection, deviceId)
        : refreshZwaveNodeCCValues(
            this._connection.connection,
            deviceId,
            Number(this._commandClass)
          ));
      this._status = "finished";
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
          gap: var(--ha-space-5);
        }

        ha-svg-icon {
          flex-shrink: 0;
          width: 48px;
          height: 48px;
        }

        ha-svg-icon.introduction {
          color: var(--primary-color);
        }

        ha-select {
          display: block;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-zwave_js-refresh-node-values": DialogZWaveJSRefreshNodeValues;
  }
}
