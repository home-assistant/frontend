import type { HomeAssistant } from "../../types";

export interface HassioHostInfo {
  agent_version: string;
  chassis: string | null;
  cpe: string | null;
  deployment: string | null;
  disk_life_time: number | null;
  disk_free: number;
  disk_total: number;
  disk_used: number;
  features: string[];
  hostname: string | null;
  kernel: string | null;
  operating_system: string | null;
  boot_timestamp: number | null;
  startup_time: number | null;
}

export interface HassioHassOSInfo {
  board: string | null;
  boot: string | null;
  update_available: boolean;
  version_latest: string | null;
  version: string | null;
  version_pending: string | null;
  data_disk: string | null;
}

export interface Datadisk {
  name: string;
  vendor: string;
  model: string;
  serial: string;
  size: number;
  id: string;
  dev_path: string;
}

export interface DatadiskList {
  devices: string[];
  disks: Datadisk[];
}

export interface HostDiskPartition {
  device: string;
  uuid: string;
  label: string;
  filesystem: string;
  size: number;
  read_only: boolean;
  mountable: boolean;
}

// Without a UDisks2 drive, name and id are dev_path and the drive fields are
// empty or false.
export interface HostDisk extends Datadisk {
  connection_bus: string;
  removable: boolean;
  ejectable: boolean;
  partitions: HostDiskPartition[];
}

export interface HostDisks {
  disks: HostDisk[];
}

export interface HostDisksUsage {
  total_bytes?: number;
  used_bytes: number;
  id: string;
  label: string;
  children?: HostDisksUsage[];
}

export const fetchHassioHostInfo = async (
  callWS: HomeAssistant["callWS"]
): Promise<HassioHostInfo> =>
  callWS({
    type: "supervisor/api",
    endpoint: "/host/info",
    method: "get",
  });

export const fetchHassioHassOsInfo = async (
  callWS: HomeAssistant["callWS"]
): Promise<HassioHassOSInfo> =>
  callWS({
    type: "supervisor/api",
    endpoint: "/os/info",
    method: "get",
  });

export const rebootHost = async (callWS: HomeAssistant["callWS"]) =>
  callWS({
    type: "supervisor/api",
    endpoint: "/host/reboot",
    method: "post",
    timeout: null,
  });

export const shutdownHost = async (callWS: HomeAssistant["callWS"]) =>
  callWS({
    type: "supervisor/api",
    endpoint: "/host/shutdown",
    method: "post",
    timeout: null,
  });

export const updateOS = async (hass: HomeAssistant) =>
  hass.callWS({
    type: "supervisor/api",
    endpoint: "/os/update",
    method: "post",
    timeout: null,
  });

export const configSyncOS = async (hass: HomeAssistant) =>
  hass.callWS({
    type: "supervisor/api",
    endpoint: "/os/config/sync",
    method: "post",
    timeout: null,
  });

export const changeHostOptions = async (
  callWS: HomeAssistant["callWS"],
  options: any
) =>
  callWS({
    type: "supervisor/api",
    endpoint: "/host/options",
    method: "post",
    data: options,
  });

export const moveDatadisk = async (
  callWS: HomeAssistant["callWS"],
  device: string
) =>
  callWS({
    type: "supervisor/api",
    endpoint: "/os/datadisk/move",
    method: "post",
    timeout: null,
    data: { device },
  });

export const listDatadisks = async (
  callWS: HomeAssistant["callWS"]
): Promise<DatadiskList> =>
  callWS<DatadiskList>({
    type: "supervisor/api",
    endpoint: "/os/datadisk/list",
    method: "get",
    timeout: null,
  });

// Empty list without UDisks2.
export const fetchHostDisks = async (
  callWS: HomeAssistant["callWS"]
): Promise<HostDisks> =>
  callWS<HostDisks>({
    type: "supervisor/api",
    endpoint: "/host/disks",
    method: "get",
    timeout: null,
  });

// `disk` is "default" for the data disk, or a mount name. Omitting maxDepth
// leaves the depth to the Supervisor, which defaults per target — walking a
// mount costs a round trip per directory, so mounts want no depth at all.
export const fetchHostDisksUsage = async (
  callWS: HomeAssistant["callWS"],
  disk = "default",
  maxDepth?: number
) =>
  callWS<HostDisksUsage>({
    type: "supervisor/api",
    endpoint: `/host/disks/${disk}/usage`,
    method: "get",
    timeout: 3600, // seconds. This can take a while
    ...(maxDepth === undefined ? {} : { params: { max_depth: maxDepth } }),
  });
