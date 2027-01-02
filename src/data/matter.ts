import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import { isComponentLoaded } from "../common/config/is_component_loaded";
import { navigate } from "../common/navigate";
import type { ExternalMessaging } from "../external_app/external_messaging";
import type { HomeAssistant } from "../types";
import {
  subscribeDeviceRegistry,
  type DeviceRegistryEntry,
} from "./device/device_registry";
import { getThreadDataSetTLV, listThreadDataSets } from "./thread";

export enum NetworkType {
  THREAD = "thread",
  WIFI = "wifi",
  ETHERNET = "ethernet",
  UNKNOWN = "unknown",
}

export enum NodeType {
  END_DEVICE = "end_device",
  SLEEPY_END_DEVICE = "sleepy_end_device",
  ROUTING_END_DEVICE = "routing_end_device",
  BRIDGE = "bridge",
  UNKNOWN = "unknown",
}

export interface MatterFabricData {
  fabric_id: number;
  vendor_id: number;
  fabric_index: number;
  fabric_label: string | null;
  vendor_name: string | null;
}

export interface MatterNodeDiagnostics {
  node_id: number;
  network_type: NetworkType;
  node_type: NodeType;
  network_name: string | null;
  ip_adresses: string[];
  mac_address: string | null;
  available: boolean;
  active_fabrics: MatterFabricData[];
  active_fabric_index: number;
}

export type MatterPingResult = Record<string, boolean>;

export type MatterTopologyStrength =
  "strong" | "medium" | "weak" | "none" | "unknown";

export interface MatterTopologyDirectionInfo {
  strength: MatterTopologyStrength;
  lqi?: number | null;
  rssi?: number | null;
}

export interface MatterNetworkTopologyNode {
  id: string;
  kind: string;
  network_type: string;
  node_id?: number | null;
  ha_device_id?: string | null;
  role?: string | null;
  available?: boolean | null;
  is_bridge?: boolean | null;
  ext_address?: string | null;
  rloc16?: number | null;
  ext_pan_id?: string | null;
  network_name?: string | null;
  ssid?: string | null;
  bssid?: string | null;
  host_name?: string | null;
  vendor_name?: string | null;
  model_name?: string | null;
  last_seen?: number | null;
}

export interface MatterNetworkTopologyConnection {
  source: string;
  target: string;
  network: string;
  strength: MatterTopologyStrength;
  source_to_target?: MatterTopologyDirectionInfo | null;
  target_to_source?: MatterTopologyDirectionInfo | null;
  via_route_table?: boolean | null;
  path_cost?: number | null;
}

export interface MatterNetworkTopology {
  collected_at: number;
  nodes: MatterNetworkTopologyNode[];
  connections: MatterNetworkTopologyConnection[];
}

export const fetchMatterNetworkTopology = (
  callWS: HomeAssistant["callWS"],
  refresh = false
): Promise<MatterNetworkTopology> =>
  callWS({
    type: "matter/network_topology",
    refresh,
  });

export const subscribeMatterNetworkTopology = (
  connection: Connection,
  callback: (topology: MatterNetworkTopology) => void
): Promise<UnsubscribeFunc> =>
  connection.subscribeMessage<MatterNetworkTopology>(callback, {
    type: "matter/subscribe_network_topology",
  });

export interface MatterCommissioningParameters {
  setup_pin_code: number;
  setup_manual_code: string;
  setup_qr_code: string;
  // Null when the Matter server does not report them.
  discriminator?: number | null;
  vendor_id?: number | null;
  product_id?: number | null;
  commissioning_timeout?: number | null;
}

export const canCommissionMatterExternal = (external?: ExternalMessaging) =>
  external?.config.canCommissionMatter;

export type MatterShareTarget = "apple_home" | "app_chooser";

export interface MatterShareDeviceParams {
  // Always sent: the iOS app falls back to it, the Android app ignores it.
  setup_qr_code: string;
  setup_pin_code: number;
  discriminator?: number;
  vendor_id?: number;
  product_id?: number;
  device_name?: string;
  remaining_seconds?: number;
}

/** The app chooser opens a window of its own, so unlike Apple Home it needs the discriminator and timeout. */
export const matterShareTargetExternal = (
  external: ExternalMessaging | undefined,
  params: MatterCommissioningParameters | undefined
): MatterShareTarget | undefined => {
  const config = external?.config;
  if (!config || !params) {
    return undefined;
  }
  if (config.canShareMatterDeviceToAppleHome) {
    return "apple_home";
  }
  if (
    config.canShareMatterDeviceToOtherApps &&
    params.discriminator != null &&
    params.commissioning_timeout != null
  ) {
    return "app_chooser";
  }
  return undefined;
};

/** Capped at `timeout` in case the clock went back. */
export const matterShareRemainingSeconds = (
  timeout: number | null | undefined,
  requestedAt: number | undefined,
  now: number
): number | undefined =>
  timeout != null && requestedAt !== undefined
    ? Math.min(timeout, Math.floor(timeout - (now - requestedAt) / 1000))
    : undefined;

/** Rejects with `{code, message}`; `code` is `canceled` when the user backed out. */
export const shareMatterDeviceExternal = (
  external: ExternalMessaging,
  params: MatterShareDeviceParams
) =>
  external.sendMessage<"matter/share_device">({
    type: "matter/share_device",
    payload: params,
  });

export const startExternalCommissioning = async (
  callWS: HomeAssistant["callWS"],
  config: HomeAssistant["config"],
  external: ExternalMessaging
) => {
  if (isComponentLoaded(config, "thread")) {
    const datasets = await listThreadDataSets(callWS);
    const preferredDataset = datasets.datasets.find(
      (dataset) => dataset.preferred
    );
    if (preferredDataset) {
      return external.fireMessage({
        type: "matter/commission",
        payload: {
          active_operational_dataset: (
            await getThreadDataSetTLV(callWS, preferredDataset.dataset_id)
          ).tlv,
          border_agent_id: preferredDataset.preferred_border_agent_id,
          mac_extended_address: preferredDataset.preferred_extended_address,
          extended_pan_id: preferredDataset.extended_pan_id,
        },
      });
    }
  }

  return external.fireMessage({
    type: "matter/commission",
  });
};

// Core's ID_TYPE_DEVICE_ID: each Matter node adds a `deviceid_` identifier
// to its device, next to an optional `serial_` one.
const MATTER_NODE_IDENTIFIER_PREFIX = "deviceid_";

const matterNodeIdentifiers = (device: DeviceRegistryEntry) =>
  device.identifiers
    .filter(
      ([domain, id]) =>
        domain === "matter" && id.startsWith(MATTER_NODE_IDENTIFIER_PREFIX)
    )
    .map(([, id]) => id);

export const watchForNewMatterDevice = (
  connection: Connection,
  callback: (device: DeviceRegistryEntry, existing: boolean) => void
): UnsubscribeFunc => {
  let knownNodes: Set<string> | undefined;
  let knownDevices: Set<string> | undefined;
  let unsubDeviceReg: UnsubscribeFunc | undefined;
  // Callers also unsubscribe after a find. The registry collection counts its
  // subscribers, so a second unsubscribe would stop its updates for everyone.
  const unsubscribe = () => {
    unsubDeviceReg?.();
    unsubDeviceReg = undefined;
    knownNodes = undefined;
    knownDevices = undefined;
  };
  // Watch for a new node rather than a new device: core merges a
  // recommissioned node into the existing device that shares its serial number.
  unsubDeviceReg = subscribeDeviceRegistry(connection, (entries) => {
    if (!knownNodes) {
      knownNodes = new Set(entries.flatMap(matterNodeIdentifiers));
      knownDevices = new Set(entries.map((entry) => entry.id));
      return;
    }
    const device = entries.find((entry) =>
      matterNodeIdentifiers(entry).some((id) => !knownNodes!.has(id))
    );
    if (device) {
      const existing = knownDevices!.has(device.id);
      unsubscribe();
      callback(device, existing);
    }
  });
  return unsubscribe;
};

export const redirectOnNewMatterDevice = (
  connection: Connection,
  callback?: () => void
): UnsubscribeFunc =>
  watchForNewMatterDevice(connection, (device) => {
    callback?.();
    navigate(`/config/devices/device/${device.id}`);
  });

// Core older than 2027.1 returns no result for the commission commands.
export interface MatterCommissionResult {
  node_id: number;
  /** Null when core found no device for the node in time. */
  device_id: string | null;
}

/** Resolves to null when the vendor is unknown. */
export const fetchMatterVendorName = async (
  callWS: HomeAssistant["callWS"],
  vendorId: number
): Promise<string | null> => {
  const result = await callWS<{ vendor_name: string | null }>({
    type: "matter/vendor_name",
    vendor_id: vendorId,
  });
  return result.vendor_name;
};

export const commissionMatterDevice = (
  callWS: HomeAssistant["callWS"],
  code: string,
  networkOnly: boolean
): Promise<MatterCommissionResult | null> =>
  callWS({
    type: "matter/commission",
    code,
    network_only: networkOnly,
  });

export const acceptSharedMatterDevice = (
  callWS: HomeAssistant["callWS"],
  pin: number
): Promise<MatterCommissionResult | null> =>
  callWS({
    type: "matter/commission_on_network",
    pin,
  });

export const matterSetWifi = (
  callWS: HomeAssistant["callWS"],
  network_name: string,
  password: string
): Promise<void> =>
  callWS({
    type: "matter/set_wifi_credentials",
    network_name,
    password,
  });

export const matterSetThread = (
  callWS: HomeAssistant["callWS"],
  thread_operation_dataset: string
): Promise<void> =>
  callWS({
    type: "matter/set_thread",
    thread_operation_dataset,
  });

export const getMatterNodeDiagnostics = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<MatterNodeDiagnostics> =>
  callWS({
    type: "matter/node_diagnostics",
    device_id,
  });

export const pingMatterNode = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<MatterPingResult> =>
  callWS({
    type: "matter/ping_node",
    device_id,
  });

export const openMatterCommissioningWindow = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<MatterCommissioningParameters> =>
  callWS({
    type: "matter/open_commissioning_window",
    device_id,
  });

export const removeMatterFabric = (
  callWS: HomeAssistant["callWS"],
  device_id: string,
  fabric_index: number
): Promise<void> =>
  callWS({
    type: "matter/remove_matter_fabric",
    device_id,
    fabric_index,
  });

export const interviewMatterNode = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<void> =>
  callWS({
    type: "matter/interview_node",
    device_id,
  });

/**
 * The network commands core offers for a device, each flag named after its
 * command. A flag core does not send is a command it does not have.
 */
export interface MatterNetworkCapabilities {
  import_thread_dataset?: boolean;
  adopt_thread_network?: boolean;
  import_wifi_credentials?: boolean;
}

export type MatterNetworkAction = keyof MatterNetworkCapabilities;

const MATTER_NETWORK_ACTIONS: MatterNetworkAction[] = [
  "import_thread_dataset",
  "adopt_thread_network",
  "import_wifi_credentials",
];

export const getMatterNetworkCapabilities = (
  callWS: HomeAssistant["callWS"],
  device_id: string
): Promise<MatterNetworkCapabilities> =>
  callWS({
    type: "matter/network_capabilities",
    device_id,
  });

/** The network actions core offers for a device, in menu order. */
export const matterNetworkActions = (
  capabilities: MatterNetworkCapabilities
): MatterNetworkAction[] =>
  MATTER_NETWORK_ACTIONS.filter((action) => capabilities[action] === true);

export const runMatterNetworkAction = (
  callWS: HomeAssistant["callWS"],
  device_id: string,
  action: MatterNetworkAction
): Promise<void> =>
  callWS({
    type: `matter/${action}`,
    device_id,
  });
