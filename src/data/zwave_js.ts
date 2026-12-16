import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { HomeAssistant } from "../types";
import { callWS as connectionCallWS } from "../util/websocket";
import type { DeviceRegistryEntry } from "./device/device_registry";

export enum InclusionState {
  /** The controller isn't doing anything regarding inclusion. */
  Idle,
  /** The controller is waiting for a node to be included. */
  Including,
  /** The controller is waiting for a node to be excluded. */
  Excluding,
  /** The controller is busy including or excluding a node. */
  Busy,
  /** The controller listening for SmartStart nodes to announce themselves. */
  SmartStart,
}

export const enum InclusionStrategy {
  /**
   * Always uses Security S2 if supported, otherwise uses Security S0 for certain devices which don't work without encryption and uses no encryption otherwise.
   *
   * Issues a warning if Security S0 or S2 is supported, but the secure bootstrapping fails.
   *
   * **This is the recommended** strategy and should be used unless there is a good reason not to.
   */
  Default = 0,
  /**
   * Include using SmartStart (requires Security S2).
   * Issues a warning if Security S2 is not supported, or the secure bootstrapping fails.
   *
   * **Should be preferred** over **Default** if supported.
   */
  SmartStart,

  /**
   * Don't use encryption, even if supported.
   *
   * **Not recommended**, because S2 should be used where possible.
   */
  Insecure,
  /**
   * Use Security S0, even if a higher security mode is supported.
   *
   * Issues a warning if Security S0 is not supported or the secure bootstrapping fails.
   *
   * **Not recommended** because S0 should be used sparingly and S2 preferred wherever possible.
   */
  Security_S0,
  /**
   * Use Security S2 and issue a warning if it is not supported or the secure bootstrapping fails.
   *
   * **Not recommended** because the *Default* strategy is more versatile and user-friendly.
   */
  Security_S2,
}

export enum SecurityClass {
  /**
   * Used internally during inclusion of a node. Don't use this!
   */
  Temporary = -2,
  /**
   * `None` is used to indicate that a node is included without security.
   * It is not meant as input to methods that accept a security class.
   */
  None = -1,
  S2_Unauthenticated = 0,
  S2_Authenticated = 1,
  S2_AccessControl = 2,
  S0_Legacy = 7,
}

/** A named list of Z-Wave features */
export enum ZWaveFeature {
  // Available starting with Z-Wave SDK 6.81
  SmartStart,
}

enum QRCodeVersion {
  S2 = 0,
  SmartStart = 1,
}

export enum Protocols {
  ZWave = 0,
  ZWaveLongRange = 1,
}

enum NodeType {
  Controller,
  /** @deprecated Use `NodeType["End Node"]` instead */
  "Routing End Node",
  "End Node" = 1,
}

export enum RFRegion {
  Europe = 0x00,
  USA = 0x01,
  "Australia/New Zealand" = 0x02,
  "Hong Kong" = 0x03,
  India = 0x05,
  Israel = 0x06,
  Russia = 0x07,
  China = 0x08,
  "USA (Long Range)" = 0x09,
  "Europe (Long Range)" = 0x0b,
  Japan = 0x20,
  Korea = 0x21,
  Unknown = 0xfe,
  "Default (EU)" = 0xff,
}

export enum NodeFirmwareUpdateStatus {
  Error_Timeout = -1,
  Error_Checksum = 0,
  Error_TransmissionFailed = 1,
  Error_InvalidManufacturerID = 2,
  Error_InvalidFirmwareID = 3,
  Error_InvalidFirmwareTarget = 4,
  Error_InvalidHeaderInformation = 5,
  Error_InvalidHeaderFormat = 6,
  Error_InsufficientMemory = 7,
  Error_InvalidHardwareVersion = 8,
  OK_WaitingForActivation = 0xfd,
  OK_NoRestart = 0xfe,
  OK_RestartPending = 0xff,
}

export enum ControllerFirmwareUpdateStatus {
  // An expected response was not received from the controller in time
  Error_Timeout = 0,
  /** The maximum number of retry attempts for a firmware fragments were reached */
  Error_RetryLimitReached,
  /** The update was aborted by the bootloader */
  Error_Aborted,
  /** This controller does not support firmware updates */
  Error_NotSupported,

  OK = 0xff,
}

export interface QRProvisioningInformation {
  version: QRCodeVersion;
  securityClasses: SecurityClass[];
  dsk: string;
  genericDeviceClass: number;
  specificDeviceClass: number;
  installerIconType: number;
  manufacturerId: number;
  productType: number;
  productId: number;
  applicationVersion: string;
  maxInclusionRequestInterval?: number | undefined;
  uuid?: string | undefined;
  supportedProtocols?: Protocols[] | undefined;
  status?: ProvisioningEntryStatus;
}

export interface PlannedProvisioningEntry {
  /** The device specific key (DSK) in the form aaaaa-bbbbb-ccccc-ddddd-eeeee-fffff-11111-22222 */
  dsk: string;
  securityClasses: SecurityClass[];
  status?: ProvisioningEntryStatus;
}

export enum ProvisioningEntryStatus {
  Active = 0,
  Inactive = 1,
}

export interface DeviceConfig {
  filename?: string;
  manufacturer?: string;
  manufacturerId?: number;
  label?: string;
  description?: string;
  devices?: {
    productType?: string | number;
    productId?: string | number;
  }[];
  firmwareVersion?: {
    min?: string;
    max?: string;
  };
}

export const MINIMUM_QR_STRING_LENGTH = 52;

export interface ZWaveJSNetwork {
  client: ZWaveJSClient;
  controller: ZWaveJSController;
}

export interface ZWaveJSClient {
  state: "connected" | "disconnected";
  ws_server_url: string;
  server_version: string;
  driver_version: string;
}

export interface ZWaveJSController {
  home_id: number | null;
  sdk_version: string | null;
  type: number | null;
  own_node_id: number | null;
  rf_region: RFRegion | null;
  is_primary: boolean | null;
  is_using_home_id_from_other_network: boolean | null;
  is_sis_present: boolean | null;
  was_real_primary: boolean | null;
  is_suc: boolean | null;
  node_type: NodeType | null;
  firmware_version: string | null;
  manufacturer_id: number | null;
  product_id: number | null;
  product_type: number | null;
  supported_function_types: number[];
  suc_node_id: number | null;
  supports_timers: boolean | null;
  is_rebuilding_routes: boolean | null;
  inclusion_state: InclusionState;
  nodes: ZWaveJSNodeStatus[];
  supports_long_range: boolean | null;
}

export interface ZWaveJSNodeStatus {
  node_id: number;
  ready: boolean | null;
  status: NodeStatus;
  is_secure: boolean | string | null;
  is_routing: boolean | null;
  zwave_plus_version: number | null;
  highest_security_class: SecurityClass | null;
  is_controller_node: boolean;
  has_firmware_update_cc: boolean;
}

export type ZWaveJSNodeCapabilities = Record<
  number,
  ZWaveJSEndpointCapability[]
>;

export interface ZWaveJSEndpointCapability {
  id: number;
  name: string;
  version: number;
  is_secure: boolean;
}

export interface ZwaveJSNodeMetadata {
  node_id: number;
  exclusion: string | null;
  inclusion: string | null;
  manual: string | null;
  wakeup: string | null;
  reset: string | null;
  device_database_url: string | null;
}

export interface ZwaveJSNodeAlerts {
  comments: ZWaveJSNodeComment[];
  is_embedded?: boolean | null;
}

export type ZWaveJSNodeConfigParams = Record<string, ZWaveJSNodeConfigParam>;

export interface ZWaveJSNodeComment {
  level: "info" | "warning" | "error";
  text: string;
}

export interface ZWaveJSNodeConfigParam {
  property: number;
  property_key: number | null;
  // null means the root endpoint
  endpoint: number | null;
  value: number | null;
  configuration_value_type: string;
  metadata: ZWaveJSNodeConfigParamMetadata;
}

export interface ZWaveJSNodeConfigParamMetadata {
  description: string | null;
  label: string | null;
  max: number | null;
  min: number | null;
  readable: boolean | null;
  writeable: boolean | null;
  type: string;
  unit: string | null;
  states?: Record<number, string>;
  default: any;
}

export interface ZWaveJSSetConfigParamData {
  type: string;
  device_id: string;
  property: number;
  endpoint: number;
  property_key?: number;
  value: string | number;
}

export interface ZWaveJSSetRawConfigParamData {
  type: string;
  device_id: string;
  property: number;
  value: number;
  value_size: number;
  value_format: number;
}

export type ZWaveJSSetConfigParamStatus = "accepted" | "queued";

export interface ZWaveJSSetRawConfigParamResult {
  status: ZWaveJSSetConfigParamStatus;
}

export interface ZWaveJSSetConfigParamResult extends ZWaveJSSetRawConfigParamResult {
  value_id: string;
}

export interface ZwaveJSNodeConfigParameterUpdate {
  id: string;
  value: number | null;
}

export interface ZWaveJSDataCollectionStatus {
  enabled: boolean;
  opted_in: boolean;
}

export interface ZWaveJSRefreshNodeStatusMessage {
  event: string;
  stage?: string;
  progress?: number;
}

export interface ZWaveJSRebuildRoutesStatusMessage {
  event: string;
  rebuild_routes_status: Record<
    number,
    "pending" | "skipped" | "done" | "failed"
  >;
}

export interface ZWaveJSControllerStatisticsUpdatedMessage {
  event: "statistics updated";
  source: "controller";
  messages_tx: number;
  messages_rx: number;
  messages_dropped_tx: number;
  messages_dropped_rx: number;
  nak: number;
  can: number;
  timeout_ack: number;
  timeout_response: number;
  timeout_callback: number;
}

export enum RssiError {
  NotAvailable = 127,
  ReceiverSaturated = 126,
  NoSignalDetected = 125,
}

export enum ProtocolDataRate {
  ZWave_9k6 = 0x01,
  ZWave_40k = 0x02,
  ZWave_100k = 0x03,
  LongRange_100k = 0x04,
}

export interface ZWaveJSNodeStatisticsUpdatedMessage {
  event: "statistics updated";
  source: "node";
  node_id: number;
  commands_tx: number;
  commands_rx: number;
  commands_dropped_tx: number;
  commands_dropped_rx: number;
  timeout_response: number;
  rtt: number | null;
  rssi: RssiError | number | null;
  lwr: ZWaveJSRouteStatistics | null;
  nlwr: ZWaveJSRouteStatistics | null;
}

export interface ZWaveJSRouteStatistics {
  protocol_data_rate: number;
  repeaters: string[];
  rssi: RssiError | number | null;
  repeater_rssi: (RssiError | number)[];
  route_failed_between: [string, string] | null;
}

export interface ZWaveJSNodeStatusUpdatedMessage {
  event: "ready" | "wake up" | "sleep" | "dead" | "alive";
  ready: boolean;
  status: NodeStatus;
}

export interface ZWaveJSFirmwareUpdateProgressMessage {
  event: "firmware update progress";
  current_file: number;
  total_files: number;
  sent_fragments: number;
  total_fragments: number;
  progress: number;
}

export interface ZWaveJSNodeFirmwareUpdateFinishedMessage {
  event: "firmware update finished";
  status: NodeFirmwareUpdateStatus;
  success: boolean;
  wait_time?: number;
  reinterview: boolean;
}

export interface ZWaveJSControllerFirmwareUpdateFinishedMessage {
  event: "firmware update finished";
  status: ControllerFirmwareUpdateStatus;
  success: boolean;
}

export type ZWaveJSNodeFirmwareUpdateCapabilities =
  | { firmware_upgradable: false }
  | {
      firmware_upgradable: true;
      firmware_targets: number[];
      continues_to_function: boolean | null;
      supports_activation: boolean | null;
    };

export interface ZWaveJSRemovedNode {
  node_id: number;
  manufacturer: string;
  label: string;
}

export interface ZWaveJSS2InclusionValidateDskAndEnterPinMessage {
  event: "validate dsk and enter pin";
  dsk: string;
}

export const enum NodeStatus {
  Unknown,
  Asleep,
  Awake,
  Dead,
  Alive,
}

export interface ZwaveJSProvisioningEntry {
  /** The device specific key (DSK) in the form aaaaa-bbbbb-ccccc-ddddd-eeeee-fffff-11111-22222 */
  dsk: string;
  securityClasses: SecurityClass[];
  nodeId?: number;
  status: ProvisioningEntryStatus;
  [prop: string]: any;
}

export interface RequestedGrant {
  /**
   * An array of security classes that are requested or to be granted.
   * The granted security classes MUST be a subset of the requested ones.
   */
  securityClasses: SecurityClass[];
  /** Whether client side authentication is requested or to be granted */
  clientSideAuth: boolean;
}

/**
 * Get the Z-Wave node ID of a device from its registry identifiers, which have
 * the form `<home id>-<node id>[-<manufacturer>:<product type>:<product id>]`.
 * Returns undefined for devices without a node, e.g. provisioning entries.
 */
export const getNodeIdFromDevice = (
  device: DeviceRegistryEntry
): number | undefined => {
  for (const [domain, identifier] of device.identifiers) {
    // a provisioning entry is identified by its DSK, whose blocks parse as numbers
    if (domain !== "zwave_js" || identifier.startsWith("provision_")) {
      continue;
    }
    const nodeId = parseInt(identifier.split("-")[1]);
    if (!isNaN(nodeId)) {
      return nodeId;
    }
  }
  return undefined;
};

export const invokeZWaveCCApi = <T = unknown>(
  callWS: HomeAssistant["callWS"],
  device_id: string,
  command_class: number,
  endpoint: number | undefined,
  method_name: string,
  parameters: any[],
  wait_for_result?: boolean
): Promise<T> =>
  callWS({
    type: "zwave_js/invoke_cc_api",
    device_id,
    command_class,
    endpoint,
    method_name,
    parameters,
    wait_for_result,
  });

export const fetchZwaveNetworkStatus = (
  connection: Connection,
  device_or_entry_id: {
    device_id?: string;
    entry_id?: string;
  }
): Promise<ZWaveJSNetwork> => {
  if (device_or_entry_id.device_id && device_or_entry_id.entry_id) {
    throw new Error("Only one of device or entry ID should be supplied.");
  }
  if (!device_or_entry_id.device_id && !device_or_entry_id.entry_id) {
    throw new Error("Either device or entry ID should be supplied.");
  }
  return connectionCallWS<ZWaveJSNetwork>(connection, {
    type: "zwave_js/network_status",
    device_id: device_or_entry_id.device_id,
    entry_id: device_or_entry_id.entry_id,
  });
};

/** Node IDs of the nodes each node can reach directly, keyed by node ID. */
export const fetchZwaveNetworkNeighbors = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
): Promise<Record<number, number[]>> =>
  callWS({
    type: "zwave_js/network_neighbors",
    entry_id,
  });

export const fetchZwaveDataCollectionStatus = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
): Promise<ZWaveJSDataCollectionStatus> =>
  callWS({
    type: "zwave_js/data_collection_status",
    entry_id,
  });

export const setZwaveDataCollectionPreference = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  opted_in: boolean
): Promise<any> =>
  callWS({
    type: "zwave_js/update_data_collection_preference",
    entry_id,
    opted_in,
  });

export const fetchZwaveProvisioningEntries = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
): Promise<ZwaveJSProvisioningEntry[]> =>
  callWS({
    type: "zwave_js/get_provisioning_entries",
    entry_id,
  });

export const subscribeAddZwaveNode = (
  connection: Connection,
  entry_id: string,
  callbackFunction: (message: any) => void,
  qr_provisioning_information?: QRProvisioningInformation,
  qr_code_string?: string,
  planned_provisioning_entry?: PlannedProvisioningEntry,
  dsk?: string,
  inclusion_strategy: InclusionStrategy = InclusionStrategy.Default
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message) => callbackFunction(message), {
    type: "zwave_js/add_node",
    entry_id: entry_id,
    inclusion_strategy,
    qr_code_string,
    qr_provisioning_information,
    planned_provisioning_entry,
    dsk,
  });

export const stopZwaveInclusion = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
) =>
  callWS({
    type: "zwave_js/stop_inclusion",
    entry_id,
  });

export const stopZwaveExclusion = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
) =>
  callWS({
    type: "zwave_js/stop_exclusion",
    entry_id,
  });

export const zwaveGrantSecurityClasses = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  securityClasses: SecurityClass[],
  clientSideAuth?: boolean
) =>
  callWS({
    type: "zwave_js/grant_security_classes",
    entry_id,
    securityClasses,
    clientSideAuth,
  });

export const zwaveTryParseDskFromQrCode = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  qr_code_string: string
) =>
  callWS<string | null>({
    type: "zwave_js/try_parse_dsk_from_qr_code_string",
    entry_id,
    qr_code_string,
  });

export const zwaveValidateDskAndEnterPin = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  pin: string | false
) =>
  callWS({
    type: "zwave_js/validate_dsk_and_enter_pin",
    entry_id,
    pin,
  });

export const zwaveSupportsFeature = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  feature: ZWaveFeature
): Promise<{ supported: boolean }> =>
  callWS({
    type: "zwave_js/supports_feature",
    entry_id,
    feature,
  });

export const zwaveParseQrCode = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  qr_code_string: string
): Promise<QRProvisioningInformation> =>
  callWS({
    type: "zwave_js/parse_qr_code_string",
    entry_id,
    qr_code_string,
  });

export const lookupZwaveDevice = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  manufacturerId: number,
  productType: number,
  productId: number,
  applicationVersion?: string
): Promise<DeviceConfig> =>
  callWS({
    type: "zwave_js/lookup_device",
    entry_id,
    manufacturerId,
    productType,
    productId,
    applicationVersion,
  });

export const provisionZwaveSmartStartNode = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  qr_provisioning_information: QRProvisioningInformation,
  protocol?: Protocols,
  device_name?: string,
  area_id?: string
): Promise<string | null> =>
  callWS({
    type: "zwave_js/provision_smart_start_node",
    entry_id,
    qr_provisioning_information,
    protocol,
    device_name,
    area_id,
  });

export const unprovisionZwaveSmartStartNode = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  dsk?: string,
  node_id?: number
): Promise<void> =>
  callWS({
    type: "zwave_js/unprovision_smart_start_node",
    entry_id,
    dsk,
    node_id,
  });

export const subscribeNewDevices = (
  connection: Connection,
  entry_id: string,
  callbackFunction: (message: any) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message) => callbackFunction(message), {
    type: "zwave_js/subscribe_new_devices",
    entry_id: entry_id,
  });

export const fetchZwaveNodeStatus = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<ZWaveJSNodeStatus> =>
  callWS({
    type: "zwave_js/node_status",
    device_id,
  });

export const fetchZwaveNodeCapabilities = (
  connection: Connection,
  device_id: string
): Promise<ZWaveJSNodeCapabilities> =>
  connectionCallWS(connection, {
    type: "zwave_js/node_capabilities",
    device_id,
  });

export const subscribeZwaveNodeStatus = (
  connection: Connection,
  device_id: string,
  callbackFunction: (message: ZWaveJSNodeStatusUpdatedMessage) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message: any) => callbackFunction(message), {
    type: "zwave_js/subscribe_node_status",
    device_id,
  });

export const fetchZwaveNodeMetadata = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<ZwaveJSNodeMetadata> =>
  callWS({
    type: "zwave_js/node_metadata",
    device_id,
  });

export const fetchZwaveNodeAlerts = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<ZwaveJSNodeAlerts> =>
  callWS({
    type: "zwave_js/node_alerts",
    device_id,
  });

export const fetchZwaveNodeConfigParameters = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<ZWaveJSNodeConfigParams> =>
  callWS({
    type: "zwave_js/get_config_parameters",
    device_id,
  });

export const subscribeZwaveNodeConfigParameterUpdates = (
  connection: Connection,
  device_id: string,
  callback: (update: ZwaveJSNodeConfigParameterUpdate) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage(callback, {
    type: "zwave_js/subscribe_config_parameter_updates",
    device_id,
  });

export const setZwaveNodeConfigParameter = (
  callWS: HomeAssistant["callWS"],
  device_id: string,
  property: number,
  endpoint: number,
  value: number,
  property_key?: number
): Promise<ZWaveJSSetConfigParamResult> => {
  const data: ZWaveJSSetConfigParamData = {
    type: "zwave_js/set_config_parameter",
    device_id,
    property,
    endpoint,
    value,
    property_key,
  };
  return callWS(data);
};

export const setZwaveNodeRawConfigParameter = (
  callWS: HomeAssistant["callWS"],
  device_id: string,
  property: number,
  value: number,
  value_size: number,
  value_format: number
): Promise<ZWaveJSSetRawConfigParamResult> => {
  const data: ZWaveJSSetRawConfigParamData = {
    type: "zwave_js/set_raw_config_parameter",
    device_id,
    property,
    value,
    value_size,
    value_format,
  };
  return callWS(data);
};

export const getZwaveNodeRawConfigParameter = (
  callWS: HomeAssistant["callWS"],
  device_id: string,
  property: number
): Promise<number> =>
  callWS<{ value: number }>({
    type: "zwave_js/get_raw_config_parameter",
    device_id,
    property,
  }).then((res) => res.value);

export const reinterviewZwaveNode = (
  connection: Connection,
  device_id: string,
  callbackFunction: (message: ZWaveJSRefreshNodeStatusMessage) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message: any) => callbackFunction(message), {
    type: "zwave_js/refresh_node_info",
    device_id,
  });

export const refreshZwaveNodeValues = (
  connection: Connection,
  device_id: string
): Promise<void> =>
  connectionCallWS(connection, {
    type: "zwave_js/refresh_node_values",
    device_id,
  });

export const refreshZwaveNodeCCValues = (
  connection: Connection,
  device_id: string,
  command_class_id: number
): Promise<void> =>
  connectionCallWS(connection, {
    type: "zwave_js/refresh_node_cc_values",
    device_id,
    command_class_id,
  });

export const rebuildZwaveNodeRoutes = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<boolean> =>
  callWS({
    type: "zwave_js/rebuild_node_routes",
    device_id,
  });

export const removeFailedZwaveNode = (
  connection: Connection,
  device_id: string,
  callbackFunction: (message: any) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message: any) => callbackFunction(message), {
    type: "zwave_js/remove_failed_node",
    device_id,
  });

export const rebuildZwaveNetworkRoutes = (
  connection: Connection,
  entry_id: string
): Promise<boolean> =>
  connectionCallWS(connection, {
    type: "zwave_js/begin_rebuilding_routes",
    entry_id,
  });

export const stopRebuildingZwaveNetworkRoutes = (
  connection: Connection,
  entry_id: string
): Promise<boolean> =>
  connectionCallWS(connection, {
    type: "zwave_js/stop_rebuilding_routes",
    entry_id,
  });

export const subscribeRebuildZwaveNetworkRoutesProgress = (
  connection: Connection,
  entry_id: string,
  callbackFunction: (message: ZWaveJSRebuildRoutesStatusMessage) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message: any) => callbackFunction(message), {
    type: "zwave_js/subscribe_rebuild_routes_progress",
    entry_id,
  });

export const subscribeZwaveControllerStatistics = (
  connection: Connection,
  entry_id: string,
  callbackFunction: (message: ZWaveJSControllerStatisticsUpdatedMessage) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message: any) => callbackFunction(message), {
    type: "zwave_js/subscribe_controller_statistics",
    entry_id,
  });

export const subscribeZwaveNodeStatistics = (
  connection: Connection,
  device_id: string,
  callbackFunction: (message: ZWaveJSNodeStatisticsUpdatedMessage) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message: any) => callbackFunction(message), {
    type: "zwave_js/subscribe_node_statistics",
    device_id,
  });

export const subscribeS2Inclusion = (
  connection: Connection,
  entry_id: string,
  callbackFunction: (
    message: ZWaveJSS2InclusionValidateDskAndEnterPinMessage
  ) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message: any) => callbackFunction(message), {
    type: "zwave_js/subscribe_s2_inclusion",
    entry_id,
  });

export const fetchZwaveIsNodeFirmwareUpdateInProgress = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<boolean> =>
  callWS({
    type: "zwave_js/is_node_firmware_update_in_progress",
    device_id,
  });

export const fetchZwaveIsAnyOTAFirmwareUpdateInProgress = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
): Promise<boolean> =>
  callWS({
    type: "zwave_js/is_any_ota_firmware_update_in_progress",
    entry_id,
  });

export const fetchZwaveNodeFirmwareUpdateCapabilities = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<ZWaveJSNodeFirmwareUpdateCapabilities> =>
  callWS({
    type: "zwave_js/get_node_firmware_update_capabilities",
    device_id,
  });

export const hardResetController = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
): Promise<string> =>
  callWS({
    type: "zwave_js/hard_reset_controller",
    entry_id,
  });

export const uploadFirmwareAndBeginUpdate = async (
  fetchWithAuth: HomeAssistant["fetchWithAuth"],
  device_id: string,
  file: File,
  target?: number,
  signal?: AbortSignal
) => {
  const fd = new FormData();
  fd.append("file", file);
  if (target !== undefined) {
    fd.append("target", target.toString());
  }
  const resp = await fetchWithAuth(
    `/api/zwave_js/firmware/upload/${device_id}`,
    {
      method: "POST",
      body: fd,
      signal,
    }
  );

  if (resp.status !== 200) {
    throw new Error(resp.statusText);
  }
};

export const subscribeZwaveNodeFirmwareUpdate = (
  connection: Connection,
  device_id: string,
  callbackFunction: (
    message:
      | ZWaveJSFirmwareUpdateProgressMessage
      | ZWaveJSControllerFirmwareUpdateFinishedMessage
      | ZWaveJSNodeFirmwareUpdateFinishedMessage
  ) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage((message: any) => callbackFunction(message), {
    type: "zwave_js/subscribe_firmware_update_status",
    device_id,
  });

export const abortZwaveNodeFirmwareUpdate = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<void> =>
  callWS({
    type: "zwave_js/abort_firmware_update",
    device_id,
  });

export const subscribeZwaveNVMBackup = (
  connection: Connection,
  entry_id: string,
  callbackFunction: (message: any) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage(callbackFunction, {
    type: "zwave_js/backup_nvm",
    entry_id,
  });

export const restoreZwaveNVM = (
  connection: Connection,
  entry_id: string,
  data: string,
  callbackFunction: (message: any) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage(callbackFunction, {
    type: "zwave_js/restore_nvm",
    entry_id,
    data,
  });

export type ZWaveJSLogUpdate = ZWaveJSLogMessageUpdate | ZWaveJSLogConfigUpdate;

interface ZWaveJSLogMessageUpdate {
  type: "log_message";
  log_message: ZWaveJSLogMessage;
}

interface ZWaveJSLogConfigUpdate {
  type: "log_config";
  log_config: ZWaveJSLogConfig;
}

export interface ZWaveJSLogMessage {
  timestamp: string;
  level: string;
  primary_tags: string;
  message: string | string[];
}

export const subscribeZWaveJSLogs = (
  connection: Connection,
  entry_id: string,
  callback: (update: ZWaveJSLogUpdate) => void
) =>
  connection.subscribeMessage<ZWaveJSLogUpdate>(callback, {
    type: "zwave_js/subscribe_log_updates",
    entry_id,
  });

export interface ZWaveJSLogConfig {
  level: string | null;
  enabled: boolean | null;
  filename: string | null;
  log_to_file: boolean | null;
  force_console: boolean | null;
}

export const fetchZWaveJSLogConfig = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
): Promise<ZWaveJSLogConfig> =>
  callWS({
    type: "zwave_js/get_log_config",
    entry_id,
  });

export const setZWaveJSLogLevel = (
  callWS: HomeAssistant["callWS"],
  entry_id: string,
  level: string
): Promise<void> =>
  callWS({
    type: "zwave_js/update_log_config",
    entry_id,
    config: { level },
  });

export const cancelSecureBootstrapS2 = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
): Promise<void> =>
  callWS({
    type: "zwave_js/cancel_secure_bootstrap_s2",
    entry_id,
  });
