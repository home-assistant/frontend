import type { HomeAssistant } from "../types";

export interface IPv6ConfiguredAddress {
  address: string;
  flowinfo: number;
  scope_id: number;
  network_prefix: number;
}

export interface IPv4ConfiguredAddress {
  address: string;
  network_prefix: number;
}

export interface Adapter {
  name: string;
  index: number | null;
  enabled: boolean;
  auto: boolean;
  default: boolean;
  ipv6: IPv6ConfiguredAddress[];
  ipv4: IPv4ConfiguredAddress[];
}

export interface NetworkConfig {
  adapters: Adapter[];
  configured_adapters: string[];
}

export interface NetworkUrls {
  internal: string | null;
  external: string | null;
  cloud: string | null;
}

export const getNetworkConfig = (callWS: HomeAssistant["callWS"]) =>
  callWS<NetworkConfig>({
    type: "network",
  });

export const setNetworkConfig = (
  callWS: HomeAssistant["callWS"],
  configured_adapters: string[]
) =>
  callWS<{ configured_adapters: string[] }>({
    type: "network/configure",
    config: {
      configured_adapters: configured_adapters,
    },
  });

export const getNetworkUrls = (callWS: HomeAssistant["callWS"]) =>
  callWS<NetworkUrls>({
    type: "network/url",
  });
