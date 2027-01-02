import type {
  Connection,
  HassConfig,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { ReactiveController, ReactiveControllerHost } from "lit";
import { html, nothing } from "lit";
import { isComponentLoaded } from "../../../../../../common/config/is_component_loaded";
import { ContextSubscriptionController } from "../../../../../../common/decorators/consume";
import { computeDeviceNameDisplay } from "../../../../../../common/entity/compute_device_name";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import {
  apiContext,
  configContext,
  configEntriesContext,
  connectionContext,
  devicesContext,
  internationalizationContext,
  statesContext,
} from "../../../../../../data/context";
import {
  fetchESPHomeDeviceCapabilities,
  fetchESPHomeDeviceWizard,
  type ESPHomeDeviceCapabilities,
  type ESPHomeDeviceWizard,
} from "../../../../../../data/esphome";
import {
  countRemainingESPHomeCapabilities,
  type ESPHomeDeviceEntityRef,
  type ESPHomeRemoteConsumers,
  deriveESPHomeSetupStatus,
  fetchESPHomeRemoteConsumers,
  getESPHomeAudioControls,
  getESPHomeRemoteEntries,
  getESPHomeSwitch,
  getESPHomeSetupCapabilityIds,
  getESPHomeWizardSwitches,
  hasESPHomeBluetoothSwitch,
  hasESPHomeSetupCapabilities,
  isESPHomeSerialConfigured,
  isESPHomeSetupDeferred,
  isMusicAssistantConfigured,
  withDeferredESPHomeDevice,
} from "../../../../../../data/esphome_setup";
import {
  saveFrontendUserData,
  subscribeFrontendUserData,
  type ESPHomeFrontendUserData,
} from "../../../../../../data/frontend";
import { listSerialPortsWithUsage } from "../../../../../../data/usb";
import { showESPHomeDeviceSetupDialog } from "../../../../../../dialogs/esphome-device-setup/show-dialog-esphome-device-setup";
import { showAlertDialog } from "../../../../../../dialogs/generic/show-dialog-box";
import type { HomeAssistant, HomeAssistantApi } from "../../../../../../types";
import { getWsErrorMessage } from "../../../../../../util/ws-error";
import "../../../../../../components/ha-alert";
import "../../ha-esphome-setup-banner";
import "../../ha-esphome-setup-reminder";

type ESPHomeSetupHost = ReactiveControllerHost & HTMLElement;

/**
 * ESPHome setup state for the device page, loaded only for ESPHome devices.
 * The page renders the banner and the reminder in different places, so this
 * controller owns the state and renders both.
 */
export class ESPHomeSetupController implements ReactiveController {
  private _deviceId?: string;

  private _capabilities?: ESPHomeDeviceCapabilities;

  private _wizard?: ESPHomeDeviceWizard;

  /** Undefined until a USB usage scan succeeds. Failures keep the previous value. */
  private _serialConfigured?: boolean;

  private _serialError?: string;

  /** Empty until a scan succeeds. Failures keep the previous value. */
  private _remoteConsumers: ESPHomeRemoteConsumers = {};

  private _userData: ESPHomeFrontendUserData | null = null;

  private _userDataReady = false;

  private _unsubUserData?: UnsubscribeFunc;

  private _userDataSubscribed = false;

  private _userDataSubGeneration = 0;

  private _capabilitiesRequest = 0;

  private _musicAssistantConfigured = false;

  private _api!: HomeAssistantApi;

  private _connection!: Connection;

  private _localize!: LocalizeFunc;

  private _hassConfig?: HassConfig;

  private _devices?: HomeAssistant["devices"];

  private _states?: HassEntityStates;

  constructor(
    private readonly _host: ESPHomeSetupHost,
    private readonly _getEntities: () => ESPHomeDeviceEntityRef[]
  ) {
    this._host.addController(this);
    new ContextSubscriptionController(this._host, apiContext, (api) => {
      this._api = api;
    });
    new ContextSubscriptionController(
      this._host,
      connectionContext,
      (value) => {
        this._connection = value.connection;
      }
    );
    new ContextSubscriptionController(
      this._host,
      internationalizationContext,
      (i18n) => {
        this._localize = i18n.localize;
      }
    );
    new ContextSubscriptionController(this._host, configContext, (value) => {
      this._hassConfig = value?.config ?? undefined;
    });
    new ContextSubscriptionController(this._host, devicesContext, (devices) => {
      this._devices = devices ?? undefined;
    });
    new ContextSubscriptionController(this._host, statesContext, (states) => {
      const previous = this._states;
      this._states = states ?? undefined;
      const switches = getESPHomeWizardSwitches(this._wizard);
      if (
        [switches.bluetooth, switches.sendspin].some(
          (entityId) => entityId && previous?.[entityId] !== states?.[entityId]
        )
      ) {
        this._host.requestUpdate();
      }
    });
    new ContextSubscriptionController(
      this._host,
      configEntriesContext,
      (entries) => {
        const configured = isMusicAssistantConfigured(entries);
        if (configured !== this._musicAssistantConfigured) {
          this._musicAssistantConfigured = configured;
          this._host.requestUpdate();
        }
      }
    );
  }

  public hostConnected(): void {
    if (this._deviceId) {
      this._subscribeUserData();
    }
  }

  public hostDisconnected(): void {
    this._unsubscribeUserData();
  }

  public clear(): void {
    this._capabilitiesRequest += 1;
    this._deviceId = undefined;
    this._unsubscribeUserData();
    this._userData = null;
    this._userDataReady = false;
    this._clearCapabilities();
  }

  public async refresh(deviceId: string): Promise<void> {
    const request = ++this._capabilitiesRequest;
    if (this._deviceId !== deviceId) {
      this._deviceId = deviceId;
      this._clearCapabilities();
    }
    const stillCurrent = () =>
      request === this._capabilitiesRequest && this._deviceId === deviceId;
    this._subscribeUserData();
    const api = this._api;
    try {
      const [capabilities, wizard, remoteConsumers] = await Promise.all([
        fetchESPHomeDeviceCapabilities(api, deviceId),
        fetchESPHomeDeviceWizard(api, deviceId),
        this._hassConfig
          ? fetchESPHomeRemoteConsumers(api, this._hassConfig).catch(
              () => this._remoteConsumers
            )
          : this._remoteConsumers,
      ]);
      if (!stillCurrent()) {
        return;
      }
      let serialConfigured = this._serialConfigured;
      let serialError: string | undefined;
      if (
        capabilities.serial_proxies.length > 0 &&
        this._hassConfig &&
        isComponentLoaded(this._hassConfig, "usb")
      ) {
        try {
          const ports = await listSerialPortsWithUsage(api);
          if (!stillCurrent()) {
            return;
          }
          serialConfigured = isESPHomeSerialConfigured(
            capabilities.serial_proxies,
            ports
          );
        } catch (err: unknown) {
          if (!stillCurrent()) {
            return;
          }
          serialError =
            getWsErrorMessage(err) ??
            this._localize("ui.panel.config.serial.loading_error");
        }
      } else {
        serialConfigured = false;
      }
      this._capabilities = capabilities;
      this._wizard = wizard;
      this._serialConfigured = serialConfigured;
      this._serialError = serialError;
      this._remoteConsumers = remoteConsumers;
      this._host.requestUpdate();
    } catch (_err) {
      if (stillCurrent()) {
        this._clearCapabilities();
      }
    }
  }

  public renderReminder() {
    const state = this._state();
    if (!state || (!state.deferred && state.remaining > 0)) {
      return nothing;
    }
    return html`<ha-esphome-setup-reminder
      .remaining=${state.remaining}
      .count=${state.count}
      @esphome-setup=${this._openDialog}
    ></ha-esphome-setup-reminder>`;
  }

  public renderBanner(deviceName: string) {
    const state = this._state();
    return html`
      ${
        this._serialError
          ? html`<ha-alert alert-type="error" class="fullwidth"
              >${this._serialError}</ha-alert
            >`
          : nothing
      }
      ${
        state && !state.deferred && state.remaining > 0
          ? html`<ha-esphome-setup-banner
              class="fullwidth"
              .deviceName=${deviceName}
              .status=${state.status}
              @esphome-setup=${this._openDialog}
              @esphome-setup-later=${this._defer}
            ></ha-esphome-setup-banner>`
          : nothing
      }
    `;
  }

  private _state() {
    const deviceId = this._deviceId;
    if (!deviceId || !this._capabilities || !this._userDataReady) {
      return undefined;
    }
    const switches = getESPHomeWizardSwitches(this._wizard);
    const audio = getESPHomeAudioControls(
      deviceId,
      this._getEntities(),
      this._states,
      switches.sendspin
    );
    const remoteEntries = getESPHomeRemoteEntries(
      deviceId,
      this._getEntities(),
      this._states,
      this._remoteConsumers
    );
    if (
      !hasESPHomeSetupCapabilities(this._capabilities, {
        bluetoothSwitch: hasESPHomeBluetoothSwitch(
          switches.bluetooth,
          this._getEntities()
        ),
        mediaPlayerSupported: audio.supported,
        remoteEntries,
      })
    ) {
      return undefined;
    }
    let status = deriveESPHomeSetupStatus(this._capabilities, {
      bluetoothEnabled: getESPHomeSwitch(switches.bluetooth, this._states)?.on,
      mediaPlayerSupported: audio.supported,
      sendspinSupported: Boolean(audio.sendspinEntityId),
      sendspinEnabled: audio.sendspinOn,
      musicAssistantConfigured: this._musicAssistantConfigured,
      serialConfigured: this._serialConfigured,
      remoteEntries,
    });
    // Unknown usage is not a completed setup. List the row so the banner stays,
    // without storing a configured or unconfigured scan.
    if (
      this._capabilities.serial_proxies.length > 0 &&
      this._serialConfigured === undefined
    ) {
      status = { ...status, serial: "not-started" };
    }
    return {
      status,
      deferred: isESPHomeSetupDeferred(this._userData, deviceId),
      remaining: countRemainingESPHomeCapabilities(status),
      count: getESPHomeSetupCapabilityIds(status).length,
    };
  }

  private _clearCapabilities() {
    this._capabilities = undefined;
    this._wizard = undefined;
    this._serialConfigured = undefined;
    this._serialError = undefined;
    this._remoteConsumers = {};
    this._host.requestUpdate();
  }

  private _unsubscribeUserData() {
    this._userDataSubGeneration += 1;
    this._userDataSubscribed = false;
    this._unsubUserData?.();
    this._unsubUserData = undefined;
  }

  private async _subscribeUserData() {
    if (this._userDataSubscribed || !this._host.isConnected) {
      return;
    }
    this._userDataSubscribed = true;
    const generation = this._userDataSubGeneration;
    try {
      const unsub = await subscribeFrontendUserData(
        this._connection,
        "esphome",
        ({ value }) => {
          if (generation !== this._userDataSubGeneration) {
            return;
          }
          this._userData = value;
          this._userDataReady = true;
          this._host.requestUpdate();
        }
      );
      if (generation !== this._userDataSubGeneration) {
        unsub();
        return;
      }
      this._unsubUserData = unsub;
    } catch (_err) {
      if (generation !== this._userDataSubGeneration) {
        return;
      }
      this._userDataSubscribed = false;
      this._userData = null;
      this._userDataReady = true;
      this._host.requestUpdate();
    }
  }

  private _openDialog = () => {
    const deviceId = this._deviceId;
    if (!deviceId) {
      return;
    }
    const device = this._devices?.[deviceId];
    showESPHomeDeviceSetupDialog(this._host, {
      deviceId,
      deviceName: device
        ? computeDeviceNameDisplay(device, this._localize)
        : undefined,
      capabilities: this._capabilities,
      wizard: this._wizard,
      remoteConsumers: this._remoteConsumers,
      mediaPlayerSupported: getESPHomeAudioControls(
        deviceId,
        this._getEntities(),
        this._states,
        getESPHomeWizardSwitches(this._wizard).sendspin
      ).supported,
      dialogClosedCallback: () => {
        if (this._deviceId === deviceId) {
          this.refresh(deviceId);
        }
      },
    });
  };

  private _defer = async () => {
    const deviceId = this._deviceId;
    if (!deviceId) {
      return;
    }
    const previous = this._userData;
    const deferred = withDeferredESPHomeDevice(previous, deviceId);
    this._userData = deferred;
    this._host.requestUpdate();
    try {
      await saveFrontendUserData(this._connection, "esphome", deferred);
    } catch (err: unknown) {
      if (this._userData === deferred) {
        this._userData = previous;
        this._host.requestUpdate();
      }
      await showAlertDialog(this._host, {
        text:
          getWsErrorMessage(err) ??
          this._localize("ui.panel.config.devices.esphome.setup_error_defer"),
      });
    }
  };
}
