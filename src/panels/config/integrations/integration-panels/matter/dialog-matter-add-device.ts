import type { ContextType } from "@lit/context";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { dynamicElement } from "../../../../../common/dom/dynamic-element-directive";
import type { HASSDomEvent } from "../../../../../common/dom/fire_event";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { computeDomain } from "../../../../../common/entity/compute_domain";
import { computeDeviceName } from "../../../../../common/entity/compute_device_name";
import { navigate, setRefreshUrl } from "../../../../../common/navigate";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-icon-button-arrow-prev";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import {
  apiContext,
  configContext,
  connectionContext,
  devicesContext,
  entitiesContext,
} from "../../../../../data/context";
import { addExternalMatterSharedDeviceListener } from "../../../../../external_app/external_app_entrypoint";
import type {
  MatterCommissionFinish,
  MatterSharedDevice,
} from "../../../../../external_app/external_messaging";
import type { MatterCommissionResult } from "../../../../../data/matter";
import {
  commissionMatterDevice,
  watchForNewMatterDevice,
} from "../../../../../data/matter";
import { DirtyStateProviderMixin } from "../../../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../../../resources/styles";
import type { HomeAssistant } from "../../../../../types";
import type { DeviceRegistryEntry } from "../../../../../data/device/device_registry";
import { updateDeviceRegistryEntry } from "../../../../../data/device/device_registry";
import {
  getAutomaticEntityIds,
  getExtendedEntityRegistryEntries,
  updateEntityRegistryEntry,
  type ExtEntityRegistryEntry,
} from "../../../../../data/entity/entity_registry";
import { showAlertDialog } from "../../../../../dialogs/generic/show-dialog-box";
import { OVERRIDE_DEVICE_CLASSES } from "../../../entities/entity-registry-settings-editor";
import "./matter-add-device/matter-add-device-apple-home";
import "./matter-add-device/matter-add-device-existing";
import "./matter-add-device/matter-add-device-generic";
import "./matter-add-device/matter-add-device-google-home";
import "./matter-add-device/matter-add-device-google-home-fallback";
import "./matter-add-device/matter-add-device-main";
import "./matter-add-device/matter-add-device-new";
import "./matter-add-device/matter-add-device-shared";
import "./matter-add-device/matter-add-device-commissioning";
import "./matter-add-device/matter-add-device-device-added";
import { showToast } from "../../../../../util/toast";
import type { MatterAddDeviceDialogParams } from "./show-dialog-add-matter-device";

export type MatterAddDeviceStep =
  | "main"
  | "new"
  | "existing"
  | "google_home"
  | "google_home_fallback"
  | "apple_home"
  | "generic"
  | "shared"
  | "commissioning"
  | "device_added";

declare global {
  interface HASSDomEvents {
    "step-selected": { step: MatterAddDeviceStep };
    "pairing-code-changed": { code: string };
  }
}

const BACK_STEP: Record<MatterAddDeviceStep, MatterAddDeviceStep | undefined> =
  {
    main: undefined,
    new: "main",
    existing: "main",
    google_home: "existing",
    google_home_fallback: "google_home",
    apple_home: "existing",
    generic: "existing",
    shared: undefined,
    commissioning: undefined,
    device_added: undefined,
  };

// Steps in which a device is being added, or was.
const BUSY_STEPS: MatterAddDeviceStep[] = [
  "new",
  "commissioning",
  "device_added",
];

@customElement("dialog-matter-add-device")
class DialogMatterAddDevice extends DirtyStateProviderMixin()(LitElement) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: HomeAssistant["entities"];

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices?: HomeAssistant["devices"];

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _dialogOpen = false;

  @state() private _open = false;

  @state() _pairingCode = "";

  @state() _step: MatterAddDeviceStep = "main";

  @state() private _newDevice?: DeviceRegistryEntry;

  @state() private _mainEntity?: ExtEntityRegistryEntry;

  @state() private _proposedDeviceName?: string;

  @state() private _commissioningFinished = false;

  @state() private _codeExpired = false;

  @state() private _vendorId?: number;

  private _codeExpiryTimeout?: number;

  private _unsubSharedDevice?: () => void;

  @state() private _deviceAddedState: {
    name: string;
    area: string | undefined;
    deviceClass: string | undefined;
    hasPendingUpdates: boolean;
  } = {
    name: "",
    area: undefined,
    deviceClass: undefined,
    hasPendingUpdates: false,
  };

  private _mainEntityFetched = false;

  // A recommissioned node joins its existing device, next to the entities of
  // its earlier nodes, so only what is new since opening belongs to it.
  private _deviceExisted = false;

  private _entityIdsAtOpen = new Set<string>();

  private _deviceIdsAtOpen = new Set<string>();

  // The device core reported for a commissioning this dialog asked it for.
  private _commissionedDeviceId?: string;

  // Counts the closes, to drop the answer to a commissioning of an earlier open.
  private _closes = 0;

  private _unsub?: UnsubscribeFunc;

  public showDialog({ sharedDevice }: MatterAddDeviceDialogParams): void {
    if (sharedDevice) {
      this._confirmSharedDevice(sharedDevice);
    }
    this._dialogOpen = true;
    this._open = true;
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._codeExpiryTimeout);
    this._stopWatching();
  }

  private _confirmSharedDevice(device: MatterSharedDevice): void {
    clearTimeout(this._codeExpiryTimeout);
    this._codeExpired = false;
    this._stopWatchingRegistry();
    this._step = "shared";
    this._pairingCode = device.code;
    this._proposedDeviceName = device.device_name ?? undefined;
    this._vendorId = device.vendor_id ?? undefined;
    if (device.remaining_seconds != null) {
      this._codeExpiryTimeout = window.setTimeout(() => {
        this._codeExpired = true;
      }, device.remaining_seconds * 1000);
    }
  }

  // Following the Google Home steps shares the device while this is open.
  private _takeSharedDevice = (device: MatterSharedDevice): boolean => {
    if (BUSY_STEPS.includes(this._step)) {
      return false;
    }
    this._confirmSharedDevice(device);
    return true;
  };

  private _startWatching(): void {
    if (this._unsub) {
      return;
    }
    this._entityIdsAtOpen = new Set(Object.keys(this._entities ?? {}));
    this._deviceIdsAtOpen = new Set(Object.keys(this._devices ?? {}));
    this._watchRegistry();
    this._unsubSharedDevice = addExternalMatterSharedDeviceListener(
      this._takeSharedDevice
    );
    if (this._waitForCommissioningFinish) {
      window.addEventListener(
        "matter-commission-finish",
        this._handleCommissionFinish
      );
    }
  }

  // An app or another controller commissions without telling which device it
  // added, so watch the registry for it.
  private _watchRegistry(): void {
    // Core reports the shared device once it is added, any other new device is
    // unrelated.
    if (this._step === "shared") {
      return;
    }
    this._unsub = watchForNewMatterDevice(
      this._connection.connection,
      (device, existing) => this._deviceFound(device, existing)
    );
  }

  private _stopWatchingRegistry(): void {
    this._unsub?.();
    this._unsub = undefined;
  }

  private _deviceFound(device: DeviceRegistryEntry, existing: boolean): void {
    // make sure a refresh of the page will navigate to the device page, old iOS apps will refresh the webview when commissioning is done
    setRefreshUrl(`/config/devices/device/${device.id}`);
    this._deviceExisted = existing;
    this._newDevice = device;
    this._fetchMainEntity();
    this._maybeShowDeviceAdded();
  }

  private _showCommissionedDevice(): void {
    if (!this._commissionedDeviceId || this._newDevice) {
      return;
    }
    const device = this._devices?.[this._commissionedDeviceId];
    if (device) {
      this._deviceFound(device, this._deviceIdsAtOpen.has(device.id));
    }
  }

  private _stopWatching(): void {
    this._stopWatchingRegistry();
    this._unsubSharedDevice?.();
    this._unsubSharedDevice = undefined;
    window.removeEventListener(
      "matter-commission-finish",
      this._handleCommissionFinish
    );
  }

  // Adding a device cannot be resumed after a page reload, so block reloads for
  // as long as the dialog is open.
  protected override get _blocksReload(): boolean {
    return this._dialogOpen;
  }

  public closeDialog(): void {
    this._open = false;
  }

  private get _waitForCommissioningFinish(): boolean {
    // When the app supports reporting Matter commissioning status, defer
    // advancing past the spinner of its own flow until we receive
    // matter/commission/finish.
    return !!this._hassConfig.auth.external?.config.hasMatterStatusReport;
  }

  private _maybeShowDeviceAdded(): void {
    if (!this._newDevice) {
      return;
    }
    // Only the app's own flow, started from the "new" step, reports back.
    // The other steps commission through core or another app.
    if (
      this._step === "new" &&
      this._waitForCommissioningFinish &&
      !this._commissioningFinished
    ) {
      return;
    }
    this._step = "device_added";
  }

  private _handleCommissionFinish = (
    ev: HASSDomEvent<MatterCommissionFinish>
  ) => {
    const { name, success } = ev.detail;
    if (!success) {
      if (this._newDevice) {
        // Device already showed up in the registry — ignore the failure signal
        // and let the user finish the rename flow.
        this._commissioningFinished = true;
        this._maybeShowDeviceAdded();
        return;
      }
      showToast(this, {
        message: this._localize(
          "ui.dialogs.matter-add-device.add_device_failed"
        ),
        duration: 2000,
      });
      this.closeDialog();
      return;
    }
    this._commissioningFinished = true;
    if (name) {
      this._proposedDeviceName = name;
    }
    this._maybeShowDeviceAdded();
  };

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_dialogOpen") && this._dialogOpen) {
      this._startWatching();
    }
    if (changedProps.has("_devices")) {
      this._showCommissionedDevice();
    }
    // Retry fetching main entity when entities update (they may not be available immediately)
    if (
      changedProps.has("_entities") &&
      this._newDevice &&
      !this._mainEntityFetched
    ) {
      this._fetchMainEntity();
    }
  }

  private _entityIdsAddedTo(device: DeviceRegistryEntry): string[] {
    return Object.values(this._entities ?? {})
      .filter(
        (e) =>
          e.device_id === device.id && !this._entityIdsAtOpen.has(e.entity_id)
      )
      .map((e) => e.entity_id);
  }

  private async _fetchMainEntity(): Promise<void> {
    if (!this._newDevice || this._mainEntityFetched) return;

    const entityIds = this._entityIdsAddedTo(this._newDevice);

    if (!entityIds.length) return;

    this._mainEntityFetched = true;

    const entries = await getExtendedEntityRegistryEntries(
      this._api.callWS,
      entityIds
    );

    this._mainEntity = Object.values(entries)
      .filter((entry): entry is ExtEntityRegistryEntry => entry !== null)
      .find((entry) => {
        if (entry.entity_category) return false;
        const domain = computeDomain(entry.entity_id);
        const deviceClasses = OVERRIDE_DEVICE_CLASSES[domain];
        if (!deviceClasses) return false;
        const deviceClass = entry.device_class ?? entry.original_device_class;
        if (!deviceClass) return false;
        return deviceClasses.some(
          (classes) => classes.length > 1 && classes.includes(deviceClass)
        );
      });
  }

  private _dialogClosed(): void {
    this._closes++;
    this._dialogOpen = false;
    this._open = false;
    this._step = "main";
    this._pairingCode = "";
    this._newDevice = undefined;
    this._commissionedDeviceId = undefined;
    this._deviceExisted = false;
    this._mainEntity = undefined;
    this._mainEntityFetched = false;
    this._proposedDeviceName = undefined;
    this._commissioningFinished = false;
    clearTimeout(this._codeExpiryTimeout);
    this._codeExpired = false;
    this._vendorId = undefined;
    this._deviceAddedState = {
      name: "",
      area: undefined,
      deviceClass: undefined,
      hasPendingUpdates: false,
    };
    this._stopWatching();
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private _handleStepSelected(ev: CustomEvent) {
    this._step = ev.detail.step;
    this._pairingCode = "";
  }

  private _handlePairingCodeChanged(ev: CustomEvent) {
    this._pairingCode = ev.detail.code;
  }

  private _handleDeviceAddedChanged(
    ev: CustomEvent<{
      name: string;
      area: string | undefined;
      deviceClass: string | undefined;
      hasPendingUpdates: boolean;
    }>
  ) {
    this._deviceAddedState = ev.detail;
  }

  private _back() {
    const backStep = BACK_STEP[this._step];
    if (!backStep) return;
    this._step = backStep;
  }

  private _renderStep() {
    return html`
      <div
        @pairing-code-changed=${this._handlePairingCodeChanged}
        @step-selected=${this._handleStepSelected}
        @device-added-changed=${this._handleDeviceAddedChanged}
      >
        ${dynamicElement(
          `matter-add-device-${this._step.replaceAll("_", "-")}`,
          {
            device: this._newDevice,
            mainEntity: this._mainEntity,
            expired: this._codeExpired,
            vendorId: this._vendorId,
            // The name typed in the app would rename an existing device.
            proposedName: this._deviceExisted
              ? undefined
              : this._proposedDeviceName,
          }
        )}
      </div>
    `;
  }

  private async _addDevice() {
    const code = this._pairingCode;
    const savedStep = this._step;
    const closes = this._closes;
    // Core reports the device it added, so there is no need to watch for it.
    this._stopWatchingRegistry();
    let result: MatterCommissionResult | null;
    try {
      this._step = "commissioning";
      result = await commissionMatterDevice(this._api.callWS, code, true);
    } catch (_err) {
      if (closes !== this._closes) {
        return;
      }
      showToast(this, {
        message: this._localize(
          "ui.dialogs.matter-add-device.add_device_failed"
        ),
        duration: 2000,
      });
      this._step = savedStep;
      this._watchRegistry();
      return;
    }
    if (closes !== this._closes) {
      return;
    }
    if (!result?.device_id) {
      // Core found no device for the node, so there is none to set up here.
      this.closeDialog();
      navigate("/config/devices/dashboard?historyBack=1&domain=matter");
      return;
    }
    // Keep showing the commissioning spinner until the device is loaded.
    this._commissionedDeviceId = result.device_id;
    this._showCommissionedDevice();
  }

  private async _finishDeviceAdded(): Promise<void> {
    const device = this._newDevice!;
    const { name, area, deviceClass, hasPendingUpdates } =
      this._deviceAddedState;

    if (hasPendingUpdates) {
      const origName = computeDeviceName(device) ?? "";
      const nameChanged = name !== origName;
      const origArea = device.area_id ?? undefined;
      const areaChanged = area !== origArea;

      if (nameChanged || areaChanged) {
        await updateDeviceRegistryEntry(this._api.callWS, device.id, {
          ...(nameChanged && { name_by_user: name || null }),
          ...(areaChanged && { area_id: area || null }),
        }).catch((err: Error) =>
          showAlertDialog(this, {
            text: this._localize(
              "ui.panel.config.integrations.config_flow.error_saving_device",
              { error: err.message }
            ),
          })
        );
      }

      // Before the renames below, while the entity still has this ID.
      if (this._mainEntity) {
        const origClass =
          this._mainEntity.device_class ??
          this._mainEntity.original_device_class ??
          undefined;
        if (deviceClass !== origClass) {
          await updateEntityRegistryEntry(
            this._api.callWS,
            this._mainEntity.entity_id,
            { device_class: deviceClass || null }
          ).catch((err: Error) =>
            showAlertDialog(this, {
              text: this._localize(
                "ui.panel.config.integrations.config_flow.error_saving_entity",
                { error: err.message }
              ),
            })
          );
        }
      }

      // Earlier nodes' entities keep their IDs, which automations may use.
      if (nameChanged && name) {
        const entityIds = this._entityIdsAddedTo(device);

        if (entityIds.length) {
          const mapping = await getAutomaticEntityIds(
            this._api.callWS,
            entityIds
          );
          await Promise.allSettled(
            Object.entries(mapping)
              .filter((entry): entry is [string, string] => !!entry[1])
              .map(([oldId, newId]) =>
                updateEntityRegistryEntry(this._api.callWS, oldId, {
                  new_entity_id: newId,
                }).catch((err: Error) =>
                  showAlertDialog(this, {
                    text: this._localize(
                      "ui.panel.config.integrations.config_flow.error_saving_entity",
                      { error: err.message }
                    ),
                  })
                )
              )
          );
        }
      }
    }

    this.closeDialog();
    navigate(`/config/devices/device/${device.id}`);
  }

  private _renderActions() {
    if (
      this._step === "apple_home" ||
      this._step === "google_home_fallback" ||
      this._step === "generic" ||
      this._step === "shared"
    ) {
      return html`
        <ha-button
          slot="primaryAction"
          @click=${this._addDevice}
          .disabled=${!this._pairingCode || this._codeExpired}
        >
          ${this._localize("ui.dialogs.matter-add-device.add_device")}
        </ha-button>
      `;
    }
    if (this._step === "new") {
      return html`
        <ha-button slot="primaryAction" @click=${this.closeDialog}>
          ${this._localize("ui.common.ok")}
        </ha-button>
      `;
    }
    if (this._step === "device_added") {
      return html`
        <ha-button slot="primaryAction" @click=${this._finishDeviceAdded}>
          ${
            this._deviceAddedState.hasPendingUpdates
              ? this._localize(
                  "ui.dialogs.matter-add-device.device_added.finish"
                )
              : this._localize("ui.dialogs.matter-add-device.device_added.skip")
          }
        </ha-button>
      `;
    }
    return nothing;
  }

  protected render() {
    if (!this._dialogOpen) {
      return nothing;
    }

    const title = this._localize(
      `ui.dialogs.matter-add-device.${this._step}.header`
    );

    const hasBackStep = BACK_STEP[this._step];

    const actions = this._renderActions();

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${title}
        prevent-scrim-close
        @closed=${this._dialogClosed}
      >
        ${
          hasBackStep
            ? html`
                <ha-icon-button-arrow-prev
                  slot="headerNavigationIcon"
                  @click=${this._back}
                ></ha-icon-button-arrow-prev>
              `
            : nothing
        }
        ${this._renderStep()}
        ${
          actions === nothing
            ? nothing
            : html`<ha-dialog-footer slot="footer">
                ${actions}
              </ha-dialog-footer>`
        }
      </ha-dialog>
    `;
  }

  static styles = [
    haStyleDialog,
    css`
      :host {
        --horizontal-padding: 24px;
      }
      ha-dialog {
        --dialog-content-padding: 0;
      }
      @media all and (max-width: 450px), all and (max-height: 500px) {
        :host {
          --horizontal-padding: 16px;
        }
      }
      .loading {
        padding: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-matter-add-device": DialogMatterAddDevice;
  }
}
