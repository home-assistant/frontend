import type { CallWS, HomeAssistant } from "../types";

export interface ESPHomeEncryptionKey {
  encryption_key: string | null;
}

export type ESPHomeSerialPortType = "TTL" | "RS232" | "RS485" | "USB_SERIAL";

export interface ESPHomeBluetoothProxyCapabilities {
  supported: boolean;
}

export interface ESPHomeZWaveProxyCapabilities {
  supported: boolean;
  home_id: number;
  config_entry_id: string | null;
}

export interface ESPHomeSerialProxy {
  name: string;
  port_type: ESPHomeSerialPortType | null;
  // `null` when no device is present (e.g. unpopulated USB port)
  url: string | null;
}

export interface ESPHomeDeviceCapabilities {
  bluetooth_proxy: ESPHomeBluetoothProxyCapabilities;
  zwave_proxy: ESPHomeZWaveProxyCapabilities;
  serial_proxies: ESPHomeSerialProxy[];
}

export interface ESPHomeWizardEntity {
  /** Null when Home Assistant has no entity for it. */
  entity_id: string | null;
  description: string;
  /** What the entity is for, such as "ble.enabled". Empty when unknown. */
  role: string;
}

/** Mirrors the entity filter selector. An entity must match all the fields set. */
export interface ESPHomeWizardEntityFilter {
  integration?: string;
  domain?: string[];
  device_class?: string[];
  /** Feature bit masks, of which the entity must support one. */
  supported_features?: number[];
}

/** A Home Assistant entity the device asks the user to pick. */
export interface ESPHomeWizardInput {
  /** Identifies the input within the device's wizard. */
  key: number;
  description: string;
  multiple?: boolean;
  /** An entity can be picked when it matches any of them. Empty allows every entity. */
  entity_filters?: ESPHomeWizardEntityFilter[];
  /** What the user picked. Empty when nothing is picked yet. */
  entity_ids: string[];
}

export interface ESPHomeWizardPage {
  title: string;
  description: string;
  entities: ESPHomeWizardEntity[];
  /** Missing when Home Assistant does not support wizard inputs. */
  inputs?: ESPHomeWizardInput[];
}

export interface ESPHomeDeviceWizard {
  pages: ESPHomeWizardPage[];
}

export const fetchESPHomeEncryptionKey = (
  callWS: HomeAssistant["callWS"],
  entry_id: string
): Promise<ESPHomeEncryptionKey> =>
  callWS({
    type: "esphome/get_encryption_key",
    entry_id,
  });

export const fetchESPHomeDeviceCapabilities = (
  hass: { callWS: CallWS },
  deviceId: string
): Promise<ESPHomeDeviceCapabilities> =>
  hass.callWS({
    type: "esphome/get_device_capabilities",
    device_id: deviceId,
  });

export const fetchESPHomeDeviceWizard = (
  hass: { callWS: CallWS },
  deviceId: string
): Promise<ESPHomeDeviceWizard> =>
  hass.callWS({
    type: "esphome/get_device_wizard",
    device_id: deviceId,
  });

/** Stores the entities picked for a wizard input and sends them to the device. */
export const setESPHomeWizardInput = (
  hass: { callWS: CallWS },
  deviceId: string,
  key: number,
  entityIds: string[]
): Promise<void> =>
  hass.callWS({
    type: "esphome/set_device_wizard_input",
    device_id: deviceId,
    key,
    entity_ids: entityIds,
  });
