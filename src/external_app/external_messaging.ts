import type { NavigateOptions } from "../common/navigate";
import type { AutomationConfig } from "../data/automation";
import type { MatterShareDeviceParams } from "../data/matter";
import type { NativeAudioCapabilities } from "./native_audio";

const CALLBACK_EXTERNAL_BUS = "externalBus";

interface CommandInFlight {
  resolve: (data: any) => void;
  reject: (err: EMError) => void;
}

export interface EMMessage {
  id?: number;
  type: string;
}

export interface EMError {
  code: string;
  message: string;
}

interface EMMessageResultSuccess {
  id: number;
  type: "result";
  success: true;
  result: unknown;
}

interface EMMessageResultError {
  id: number;
  type: "result";
  success: false;
  error: EMError;
}

interface EMOutgoingMessageConfigGet extends EMMessage {
  type: "config/get";
}

interface EMOutgoingMessageEntityAddToGetActions extends EMMessage {
  type: "entity/add_to/get_actions";
  payload: {
    entity_id: string;
  };
}

interface EMOutgoingMessageMatterShareDevice extends EMMessage {
  type: "matter/share_device";
  payload: MatterShareDeviceParams;
}

interface EMOutgoingMessageBarCodeScan extends EMMessage {
  type: "bar_code/scan";
  payload: {
    title: string;
    description: string;
    alternative_option_label?: string;
  };
}

interface EMOutgoingMessageBarCodeClose extends EMMessage {
  type: "bar_code/close";
}

interface EMOutgoingMessageBarCodeNotify extends EMMessage {
  type: "bar_code/notify";
  payload: {
    message: string;
  };
}

interface EMOutgoingMessageMatterCommission extends EMMessage {
  type: "matter/commission";
  payload?: {
    mac_extended_address: string | null;
    extended_pan_id: string | null;
    border_agent_id: string | null;
    active_operational_dataset: string | null;
  };
}

interface EMOutgoingMessageImportThreadCredentials extends EMMessage {
  type: "thread/import_credentials";
}

// Streams the app can send to a camera itself
export type WebRtcStreamType = "microphone";

// Error codes the app rejects webrtc/stream/start with, or stops a stream with
export const WEBRTC_STREAM_ERROR_CODES = [
  "microphone_denied", // User denied the microphone permission
  "server_unavailable", // No API for the server, or its connection never became ready
  "signaling_failed", // camera/webrtc/offer failed, or Home Assistant sent an error event
  "connection_failed", // WebRTC connection failed, or dropped for more than 5 seconds
  "timeout", // Not connected 25 seconds after the permission step
  "interrupted", // App went to the background, a new start replaced it, or a page load cleared it
  "unsupported_stream_type", // App does not know the requested stream type
  "unknown", // Unexpected error, message holds the error of the app
] as const;

export type WebRtcStreamErrorCode = (typeof WEBRTC_STREAM_ERROR_CODES)[number];

interface EMOutgoingMessageWebRtcStreamStart extends EMMessage {
  type: "webrtc/stream/start";
  payload: {
    stream_type: WebRtcStreamType;
    entity_id: string;
  };
}

interface EMOutgoingMessageWebRtcStreamStop extends EMMessage {
  type: "webrtc/stream/stop";
  payload: {
    session_id: string;
  };
}

interface EMOutgoingMessageWithAnswer {
  "config/get": {
    request: EMOutgoingMessageConfigGet;
    response: ExternalConfig;
  };
  "entity/add_to/get_actions": {
    request: EMOutgoingMessageEntityAddToGetActions;
    response: ExternalEntityAddToActions;
  };
  "matter/share_device": {
    request: EMOutgoingMessageMatterShareDevice;
    // The app answers with an empty object; the outcome is the resolution itself.
    response: Record<string, never>;
  };
  // Replies once the stream is connected
  "webrtc/stream/start": {
    request: EMOutgoingMessageWebRtcStreamStart;
    response: { session_id: string };
  };
}

interface EMOutgoingMessageExoplayerPlayHLS extends EMMessage {
  type: "exoplayer/play_hls";
  payload: {
    url: string;
    muted: boolean;
  };
}
interface EMOutgoingMessageExoplayerResize extends EMMessage {
  type: "exoplayer/resize";
  payload: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
}

interface EMOutgoingMessageExoplayerStop extends EMMessage {
  type: "exoplayer/stop";
}

interface EMOutgoingMessageThemeUpdate extends EMMessage {
  type: "theme-update";
}

interface EMOutgoingMessageHaptic extends EMMessage {
  type: "haptic";
  payload: { hapticType: string };
}

interface EMOutgoingMessageConnectionStatus extends EMMessage {
  type: "connection-status";
  payload: { event: string };
}

interface EMOutgoingMessageFrontendLoaded extends EMMessage {
  type: "frontend/loaded"; // Fired once the launch screen is removed; with hasSplashscreen this is after the first panel has rendered
}

interface EMOutgoingMessageAppConfiguration extends EMMessage {
  type: "config_screen/show";
}

interface EMOutgoingMessageTagWrite extends EMMessage {
  type: "tag/write";
  payload: {
    name: string | null;
    tag: string;
  };
}

interface EMOutgoingMessageSidebarShow extends EMMessage {
  type: "sidebar/show";
}

interface EMOutgoingMessageAssistShow extends EMMessage {
  type: "assist/show";
  payload?: {
    pipeline_id: "preferred" | "last_used" | string;
    start_listening: boolean;
  };
}

interface EMOutgoingMessageAssistSettings extends EMMessage {
  type: "assist/settings";
}

interface EMOutgoingMessageImprovScan extends EMMessage {
  type: "improv/scan";
}

interface EMOutgoingMessageImprovConfigureDevice extends EMMessage {
  type: "improv/configure_device";
  payload: {
    name: string;
  };
}

interface EMOutgoingMessageThreadStoreInPlatformKeychain extends EMMessage {
  type: "thread/store_in_platform_keychain";
  payload: {
    mac_extended_address: string | null;
    border_agent_id: string | null;
    active_operational_dataset: string;
    extended_pan_id: string;
  };
}

interface EMOutgoingMessageAddEntityTo extends EMMessage {
  type: "entity/add_to";
  payload: {
    entity_id: string;
    app_payload: string; // Opaque string received from get_actions
  };
}

interface EMOutgoingMessageEntityControlled extends EMMessage {
  type: "entity/controlled";
  payload: {
    entity_ids: string[];
    domain: string;
    service: string;
  };
}

interface EMOutgoingMessageMoreInfoOpened extends EMMessage {
  type: "more_info/opened";
  payload: {
    entity_id: string;
  };
}

interface EMOutgoingMessageMoreInfoClosed extends EMMessage {
  type: "more_info/closed";
  payload: {
    entity_id: string;
  };
}

interface EMOutgoingMessageFocusElement extends EMMessage {
  type: "focus_element";
  payload: {
    element_id: string;
  };
}

interface EMOutgoingMessageReloadAndClearCache extends EMMessage {
  type: "frontend/reload_and_clear_cache";
}

// These types are handled internally by the Android app via postMessage.
// They are not sent by the frontend and should not be used directly.
// They are intentionally listed here to prevent anyone from using them unintentionally.
type RejectedEMMessageType = "onHomeAssistantSetTheme" | "handleBlob";

type EMOutgoingMessageWithoutAnswer =
  | EMMessageResultError
  | EMMessageResultSuccess
  | EMOutgoingMessageAppConfiguration
  | EMOutgoingMessageAssistShow
  | EMOutgoingMessageBarCodeClose
  | EMOutgoingMessageBarCodeNotify
  | EMOutgoingMessageBarCodeScan
  | EMOutgoingMessageConnectionStatus
  | EMOutgoingMessageFrontendLoaded
  | EMOutgoingMessageExoplayerPlayHLS
  | EMOutgoingMessageExoplayerResize
  | EMOutgoingMessageExoplayerStop
  | EMOutgoingMessageHaptic
  | EMOutgoingMessageImportThreadCredentials
  | EMOutgoingMessageMatterCommission
  | EMOutgoingMessageMoreInfoOpened
  | EMOutgoingMessageMoreInfoClosed
  | EMOutgoingMessageSidebarShow
  | EMOutgoingMessageTagWrite
  | EMOutgoingMessageThemeUpdate
  | EMOutgoingMessageThreadStoreInPlatformKeychain
  | EMOutgoingMessageImprovScan
  | EMOutgoingMessageImprovConfigureDevice
  | EMOutgoingMessageAddEntityTo
  | EMOutgoingMessageEntityControlled
  | EMOutgoingMessageFocusElement
  | EMOutgoingMessageReloadAndClearCache
  | EMOutgoingMessageAssistSettings
  | EMOutgoingMessageWebRtcStreamStop;

export interface EMIncomingMessageRestart {
  id: number;
  type: "command";
  command: "restart";
}
export interface EMIncomingMessageNavigate {
  id: number;
  type: "command";
  command: "navigate";
  payload: {
    path: string;
    options?: NavigateOptions;
  };
}

export interface EMIncomingMessageShowNotifications {
  id: number;
  type: "command";
  command: "notifications/show";
}

export interface EMIncomingMessageToggleSidebar {
  id: number;
  type: "command";
  command: "sidebar/toggle";
}

export interface EMIncomingMessageShowSidebar {
  id: number;
  type: "command";
  command: "sidebar/show";
}

export interface EMIncomingMessageShowAutomationEditor {
  id: number;
  type: "command";
  command: "automation/editor/show";
  payload?: {
    config?: Partial<AutomationConfig>;
  };
}

export interface EMIncomingMessageBarCodeScanResult {
  id: number;
  type: "command";
  command: "bar_code/scan_result";
  payload: {
    // A string decoded from the barcode data.
    rawValue: string;
    // https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API#supported_barcode_formats
    format:
      | "aztec"
      | "code_128"
      | "code_39"
      | "code_93"
      | "codabar"
      | "data_matrix"
      | "ean_13"
      | "ean_8"
      | "itf"
      | "pdf417"
      | "qr_code"
      | "upc_a"
      | "upc_e"
      | "unknown";
  };
}

export interface EMIncomingMessageBarCodeScanAborted {
  id: number;
  type: "command";
  command: "bar_code/aborted";
  payload: {
    reason: "canceled" | "alternative_options";
  };
}

export interface ImprovDiscoveredDevice {
  name: string;
}

export interface EMIncomingMessageImprovDeviceDiscovered extends EMMessage {
  id: number;
  type: "command";
  command: "improv/discovered_device";
  payload: ImprovDiscoveredDevice;
}

export interface EMIncomingMessageImprovDeviceSetupDone extends EMMessage {
  id: number;
  type: "command";
  command: "improv/device_setup_done";
}

export interface EMIncomingMessageKioskModeSet {
  id: number;
  type: "command";
  command: "kiosk_mode/set";
  payload: {
    enable: boolean;
  };
}

export interface MatterCommissionFinish {
  name: string | null;
  success: boolean;
}

export interface EMIncomingMessageMatterCommissionFinish extends EMMessage {
  id: number;
  type: "command";
  command: "matter/commission/finish";
  payload: MatterCommissionFinish;
}

export interface MatterSharedDevice {
  code: string; // Manual pairing code
  device_name?: string | null;
  remaining_seconds?: number; // Until the code expires
  room_name?: string | null;
  vendor_id?: number | null;
  product_id?: number | null;
}

// Sent when the user picked Home Assistant for a device outside the app. An
// error result means the app has to add the device itself.
export interface EMIncomingMessageMatterAddDevice extends EMMessage {
  id: number;
  type: "command";
  command: "matter/add_device";
  payload: MatterSharedDevice;
}

export interface WebRtcStreamStopped {
  session_id: string;
  code: WebRtcStreamErrorCode;
  message: string; // Fallback error message from the app
}

// Sent when a connected stream ends without the frontend stopping it
export interface EMIncomingMessageWebRtcStreamStopped extends EMMessage {
  id: number;
  type: "command";
  command: "webrtc/stream/stopped";
  payload: WebRtcStreamStopped;
}

export type EMIncomingMessageCommands =
  | EMIncomingMessageRestart
  | EMIncomingMessageNavigate
  | EMIncomingMessageShowNotifications
  | EMIncomingMessageToggleSidebar
  | EMIncomingMessageShowSidebar
  | EMIncomingMessageShowAutomationEditor
  | EMIncomingMessageBarCodeScanResult
  | EMIncomingMessageBarCodeScanAborted
  | EMIncomingMessageImprovDeviceDiscovered
  | EMIncomingMessageImprovDeviceSetupDone
  | EMIncomingMessageMatterCommissionFinish
  | EMIncomingMessageMatterAddDevice
  | EMIncomingMessageKioskModeSet
  | EMIncomingMessageWebRtcStreamStopped;

type EMIncomingMessage =
  EMMessageResultSuccess | EMMessageResultError | EMIncomingMessageCommands;

type EMIncomingMessageHandler = (msg: EMIncomingMessageCommands) => boolean;

export interface ExternalConfig {
  nativeAudio?: NativeAudioCapabilities;
  hasSettingsScreen?: boolean;
  hasSidebar?: boolean;
  canWriteTag?: boolean;
  hasExoPlayer?: boolean;
  canCommissionMatter?: boolean;
  hasMatterStatusReport?: boolean;
  canShareMatterDeviceToAppleHome?: boolean;
  canShareMatterDeviceToOtherApps?: boolean;
  canImportThreadCredentials?: boolean;
  canTransferThreadCredentialsToKeychain?: boolean;
  hasAssist?: boolean;
  hasBarCodeScanner?: number;
  canSetupImprov?: boolean;
  appVersion?: string;
  hasEntityAddTo?: boolean; // Supports "Add to" from more-info dialog, with action coming from external app
  hasAssistSettings?: boolean; // Shows the "This device" section in voice assistant settings
  hasSplashscreen?: boolean; // App covers the frontend with its own loading screen until frontend/loaded, so the launch screen is removed without animation
  webrtc?: {
    hasCameraMicrophoneStream?: boolean; // App streams the microphone to a camera itself with webrtc/stream/start, used when the frontend has no secure context
  };
}

export interface NativeAudioPreferenceChangeDetail {
  preferNativePlayer?: boolean;
  allowRemoteControl?: boolean;
}

export interface ExternalEntityAddToAction {
  enabled: boolean;
  name: string; // Translated name of the action to be displayed in the UI
  details?: string; // Optional translated details of the action to be displayed in the UI
  mdi_icon: string; // MDI icon name to be displayed in the UI (e.g., "mdi:car")
  app_payload: string; // Opaque string to be sent back when the action is selected
}

export interface ExternalEntityAddToActions {
  actions: ExternalEntityAddToAction[];
}

export class ExternalMessaging {
  public config!: ExternalConfig;

  public commands: Record<number, CommandInFlight> = {};

  public msgId = 0;

  private _nativeAudioPreferences?: Partial<
    Pick<
      NativeAudioCapabilities,
      "prefer_native_player" | "allow_remote_control"
    >
  >;

  private _commandHandler?: EMIncomingMessageHandler;

  public async attach() {
    window[CALLBACK_EXTERNAL_BUS] = (msg) => this.receiveMessage(msg);
    window.addEventListener(
      "companion-native-audio-preference-change",
      this._handleNativeAudioPreferenceChanged
    );
    window.addEventListener("connection-status", (ev) =>
      this.fireMessage({
        type: "connection-status",
        payload: { event: ev.detail },
      })
    );
    this.config = await this.sendMessage<"config/get">({
      type: "config/get",
    });
    this._applyNativeAudioPreferences();
  }

  public updateNativeAudioPreferences(
    preferences: NativeAudioPreferenceChangeDetail
  ) {
    const updated: Partial<
      Pick<
        NativeAudioCapabilities,
        "prefer_native_player" | "allow_remote_control"
      >
    > = {};
    if (typeof preferences.preferNativePlayer === "boolean") {
      updated.prefer_native_player = preferences.preferNativePlayer;
    }
    if (typeof preferences.allowRemoteControl === "boolean") {
      updated.allow_remote_control = preferences.allowRemoteControl;
    }
    this._nativeAudioPreferences = {
      ...this._nativeAudioPreferences,
      ...updated,
    };
    this._applyNativeAudioPreferences();
  }

  private _handleNativeAudioPreferenceChanged = (event: Event) => {
    this.updateNativeAudioPreferences(
      (event as CustomEvent<NativeAudioPreferenceChangeDetail>).detail ?? {}
    );
  };

  private _applyNativeAudioPreferences() {
    if (this.config?.nativeAudio && this._nativeAudioPreferences) {
      Object.assign(this.config.nativeAudio, this._nativeAudioPreferences);
    }
  }

  public addCommandHandler(handler: EMIncomingMessageHandler) {
    this._commandHandler = handler;
  }

  /**
   * Send message to external app that expects a response.
   * @param msg message to send
   */
  public sendMessage<
    T extends keyof EMOutgoingMessageWithAnswer,
    TType extends string = EMOutgoingMessageWithAnswer[T]["request"]["type"],
  >(
    msg: EMOutgoingMessageWithAnswer[T]["request"] & {
      type: TType &
        (TType extends RejectedEMMessageType
          ? "ERROR: message type is rejected"
          : {});
    }
  ): Promise<EMOutgoingMessageWithAnswer[T]["response"]> {
    const msgId = ++this.msgId;
    msg.id = msgId;

    this._sendExternal(msg);

    return new Promise<EMOutgoingMessageWithAnswer[T]["response"]>(
      (resolve, reject) => {
        this.commands[msgId] = { resolve, reject };
      }
    );
  }

  /**
   * Send message to external app without expecting a response.
   * @param msg message to send
   */
  public fireMessage<T extends string>(
    msg: EMOutgoingMessageWithoutAnswer & {
      type: T &
        (T extends RejectedEMMessageType
          ? "ERROR: message type is rejected"
          : {});
    }
  ) {
    if (!msg.id) {
      msg.id = ++this.msgId;
    }
    this._sendExternal(msg);
  }

  public receiveMessage(msg: EMIncomingMessage) {
    if (__DEV__) {
      // eslint-disable-next-line no-console
      console.log("Receiving message from external app", msg);
    }

    if (msg.type === "command") {
      if (!this._commandHandler || !this._commandHandler(msg)) {
        let code: string;
        let message: string;
        if (this._commandHandler) {
          code = "not_ready";
          message = "Command handler not ready";
        } else {
          code = "unknown_command";
          message = `Unknown command ${msg.command}`;
        }
        // eslint-disable-next-line no-console
        console.warn(message, msg);
        this.fireMessage({
          id: msg.id,
          type: "result",
          success: false,
          error: {
            code,
            message,
          },
        });
      }
      return;
    }

    const pendingCmd = this.commands[msg.id];

    if (!pendingCmd) {
      // eslint-disable-next-line no-console
      console.warn(`Received unknown msg ID`, msg.id);
      return;
    }

    if (msg.type === "result") {
      if (msg.success) {
        pendingCmd.resolve(msg.result);
      } else {
        pendingCmd.reject(msg.error);
      }
    }
  }

  protected _sendExternal(msg: EMMessage) {
    if (__DEV__) {
      // eslint-disable-next-line no-console
      console.log("Sending message to external app", msg);
    }
    fireExternalBusMessage(msg);
  }
}

/**
 * Post a message to the companion app's external bus without needing an
 * `ExternalMessaging` instance (i.e. without `hass`). Returns `false` when no
 * external bridge is present, so callers can fall back to browser behavior.
 */
export const fireExternalBusMessage = (msg: EMMessage): boolean => {
  if (window.externalAppV2) {
    window.externalAppV2.postMessage(
      JSON.stringify({ type: CALLBACK_EXTERNAL_BUS, payload: msg })
    );
  } else if (window.externalApp) {
    window.externalApp.externalBus(JSON.stringify(msg));
  } else if (window.webkit?.messageHandlers?.externalBus) {
    window.webkit.messageHandlers.externalBus.postMessage(msg);
  } else {
    return false;
  }
  return true;
};
