import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import { DEFAULT_BATTERY_THRESHOLD } from "../../../../common/entity/battery_low";
import { computeDeviceNameDisplay } from "../../../../common/entity/compute_device_name";
import { computeDomain } from "../../../../common/entity/compute_domain";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-adaptive-dialog";
import "../../../../components/ha-alert";
import "../../../../components/ha-area-picker";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-labels-picker";
import type { HaSwitch } from "../../../../components/ha-switch";
import "../../../../components/input/ha-input";
import type { HaInput } from "../../../../components/input/ha-input";
import {
  entitiesContext,
  entityStatesHubContext,
} from "../../../../data/context";
import type { DeviceRegistryEntry } from "../../../../data/device/device_registry";
import {
  findBatteryEntity,
  findBatteryLowEntity,
} from "../../../../data/entity/entity_registry";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import type { EntityStatesHub } from "../../../../state/entity-states-hub";
import type { HomeAssistant } from "../../../../types";
import type { DeviceRegistryDetailDialogParams } from "./show-dialog-device-registry-detail";

interface DeviceFormState {
  nameByUser: string;
  areaId: string;
  labels: string[];
  disabledBy: DeviceRegistryEntry["disabled_by"];
  batteryThreshold?: string;
}

@customElement("dialog-device-registry-detail")
class DialogDeviceRegistryDetail extends DirtyStateProviderMixin<DeviceFormState>()(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _open = false;

  @state() private _nameByUser!: string;

  @state() private _error?: string;

  @state() private _params?: DeviceRegistryDetailDialogParams;

  @state() private _areaId!: string;

  @state() private _labels!: string[];

  @state() private _disabledBy!: DeviceRegistryEntry["disabled_by"];

  @state() private _submitting = false;

  // undefined: threshold not used, so no field. Empty: use the default.
  @state() private _batteryThreshold?: string;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: HomeAssistant["entities"];

  // Read once when the dialog opens, so state changes don't need to rerender
  @consume({ context: entityStatesHubContext, subscribe: true })
  private _statesHub!: EntityStatesHub;

  public async showDialog(
    params: DeviceRegistryDetailDialogParams
  ): Promise<void> {
    this._params = params;
    this._error = undefined;
    this._nameByUser = this._params.device.name_by_user || "";
    this._areaId = this._params.device.area_id || "";
    this._labels = this._params.device.labels || [];
    this._disabledBy = this._params.device.disabled_by;
    this._batteryThreshold = undefined;
    this._open = true;
    // The contexts are only available once the dialog is in the DOM
    await this.updateComplete;
    if (this._usesBatteryThreshold(params.device.id)) {
      this._batteryThreshold =
        params.device.battery_threshold?.toString() ?? "";
    }
    this._initDirtyTracking({ type: "deep" }, this._currentState());
  }

  // Only for a percentage sensor on a device that doesn't report low itself
  private _usesBatteryThreshold(deviceId: string): boolean {
    const states = Object.fromEntries(this._statesHub.states);
    const entities = Object.values(this._entities).filter(
      (entity) => entity.device_id === deviceId
    );
    const battery = findBatteryEntity(states, entities);
    return (
      !!battery &&
      computeDomain(battery.entity_id) === "sensor" &&
      !findBatteryLowEntity(states, entities)
    );
  }

  private _currentState(): DeviceFormState {
    return {
      nameByUser: this._nameByUser,
      areaId: this._areaId,
      labels: this._labels,
      disabledBy: this._disabledBy,
      batteryThreshold: this._batteryThreshold,
    };
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._error = "";
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }
    const device = this._params.device;
    return html`
      <ha-adaptive-dialog
        .open=${this._open}
        header-title=${computeDeviceNameDisplay(device, this._localize)}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        <div>
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert> `
              : ""
          }
          <div class="form">
            <ha-input
              autofocus
              .value=${this._nameByUser}
              @input=${this._nameChanged}
              .label=${this._localize("ui.dialogs.device-registry-detail.name")}
              .placeholder=${device.name || ""}
              .disabled=${this._submitting}
            ></ha-input>
            <ha-area-picker
              .value=${this._areaId}
              @value-changed=${this._areaPicked}
            ></ha-area-picker>
            <ha-labels-picker
              .value=${this._labels}
              @value-changed=${this._labelsChanged}
            ></ha-labels-picker>
            ${
              this._batteryThreshold === undefined
                ? nothing
                : html`<ha-input
                    type="number"
                    min="0"
                    max="100"
                    input-suffix="%"
                    .value=${this._batteryThreshold}
                    .placeholder=${String(DEFAULT_BATTERY_THRESHOLD)}
                    .label=${this._localize(
                      "ui.dialogs.device-registry-detail.battery_threshold"
                    )}
                    .hint=${this._localize(
                      "ui.dialogs.device-registry-detail.battery_threshold_hint",
                      { default: DEFAULT_BATTERY_THRESHOLD }
                    )}
                    auto-validate
                    .disabled=${this._submitting}
                    @input=${this._batteryThresholdInput}
                  ></ha-input>`
            }
            <div class="row">
              <ha-switch
                .checked=${!this._disabledBy}
                .disabled=${
                  this._params.device.disabled_by === "config_entry" ||
                  this._params.device.disabled_by === "device"
                }
                @change=${this._disabledByChanged}
              >
                <div>
                  ${this._localize(
                    "ui.dialogs.device-registry-detail.enabled_label",
                    {
                      type: this._localize(
                        `ui.dialogs.device-registry-detail.type.${
                          device.entry_type || "device"
                        }`
                      ),
                    }
                  )}
                </div>
                <div class="secondary">
                  ${
                    this._disabledBy && this._disabledBy !== "user"
                      ? this._localize(
                          "ui.dialogs.device-registry-detail.enabled_cause",
                          {
                            type: this._localize(
                              `ui.dialogs.device-registry-detail.type.${
                                device.entry_type || "device"
                              }`
                            ),
                            cause: this._localize(
                              `config_entry.disabled_by.${this._disabledBy}`
                            ),
                          }
                        )
                      : ""
                  }
                  ${this._localize(
                    "ui.dialogs.device-registry-detail.enabled_description"
                  )}
                </div>
              </ha-switch>
            </div>
          </div>
        </div>

        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            @click=${this.closeDialog}
            .disabled=${this._submitting}
            appearance="plain"
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            @click=${this._updateEntry}
            .disabled=${this._submitting || !this.isDirtyState}
          >
            ${this._localize("ui.dialogs.device-registry-detail.update")}
          </ha-button>
        </ha-dialog-footer>
      </ha-adaptive-dialog>
    `;
  }

  private _nameChanged(ev: InputEvent): void {
    this._error = undefined;
    this._nameByUser = (ev.target as HaInput).value ?? "";
    this._updateDirtyState(this._currentState());
  }

  private _batteryThresholdInput(ev: InputEvent): void {
    this._error = undefined;
    this._batteryThreshold = (ev.target as HaInput).value ?? "";
    this._updateDirtyState(this._currentState());
  }

  private _areaPicked(event: CustomEvent): void {
    this._areaId = event.detail.value;
    this._updateDirtyState(this._currentState());
  }

  private _labelsChanged(event: CustomEvent): void {
    this._labels = event.detail.value;
    this._updateDirtyState(this._currentState());
  }

  private _disabledByChanged(ev: Event): void {
    this._disabledBy = (ev.target as HaSwitch).checked ? null : "user";
    this._updateDirtyState(this._currentState());
  }

  private async _updateEntry(): Promise<void> {
    this._submitting = true;
    const batteryThreshold = this._batteryThreshold
      ? Number(this._batteryThreshold)
      : null;
    try {
      await this._params!.updateEntry({
        name_by_user: this._nameByUser.trim() || null,
        area_id: this._areaId || null,
        labels: this._labels || null,
        disabled_by: this._disabledBy || null,
        // Only sent when changed, so other edits work without the core field
        ...(this._batteryThreshold !== undefined &&
          batteryThreshold !==
            (this._params!.device.battery_threshold ?? null) && {
            battery_threshold: batteryThreshold,
          }),
      });
      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err: any) {
      this._error =
        err.message ||
        this._localize("ui.dialogs.device-registry-detail.unknown_error");
    } finally {
      this._submitting = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-button.warning {
          margin-right: auto;
          margin-inline-end: auto;
          margin-inline-start: initial;
        }
        ha-input,
        ha-labels-picker,
        ha-area-picker {
          display: block;
          margin-bottom: var(--ha-space-4);
          --ha-input-padding-bottom: 0;
        }
        ha-switch {
          direction: var(--direction);
        }
        ha-switch::part(label) {
          margin-inline-start: var(--ha-space-4);
          line-height: var(--ha-line-height-normal);
        }
        .row {
          margin-top: 8px;
          color: var(--primary-text-color);
          display: flex;
          align-items: center;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-device-registry-detail": DialogDeviceRegistryDetail;
  }
}
