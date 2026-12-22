import { manifest } from "../../manifest";
import {
  configEntry,
  device,
  minutesAgo,
  registryEntry,
  withRegistryLinks,
} from "../helpers";
import type { ConnectivityFixtures } from "../types";

const ENTRY_ID = "mock-rf-bridge";

const DEVICES = [
  device(
    "rf-bridge-garage",
    "Garage bridge",
    "Sonoff",
    "RF Bridge R2",
    ENTRY_ID,
    { area_id: "garden" }
  ),
  device("rf-bridge-shed", "Shed bridge", "Sonoff", "RF Bridge R2", ENTRY_ID),
];

const REGISTRY_ENTRIES = [
  registryEntry(
    "radio_frequency.garage_bridge",
    "rf-bridge-garage",
    ENTRY_ID,
    "esphome",
    "Transmitter"
  ),
  registryEntry(
    "radio_frequency.garage_bridge_receiver",
    "rf-bridge-garage",
    ENTRY_ID,
    "esphome",
    "Receiver"
  ),
  registryEntry(
    "radio_frequency.shed_bridge",
    "rf-bridge-shed",
    ENTRY_ID,
    "esphome",
    "Transmitter"
  ),
];

export const radioFrequencyFixtures: ConnectivityFixtures = {
  components: ["radio_frequency"],
  commands: ["radio_frequency/"],
  manifests: [
    manifest("radio_frequency", "Radio frequency", {
      config_flow: false,
      integration_type: "entity",
    }),
    manifest("esphome", "ESPHome", { integration_type: "device" }),
  ],
  configEntries: [
    { type: "device", entry: configEntry(ENTRY_ID, "esphome", "RF Bridge") },
  ],
  devices: DEVICES,
  entityRegistryEntries: REGISTRY_ENTRIES,
  entities: () =>
    withRegistryLinks(REGISTRY_ENTRIES, {
      "radio_frequency.garage_bridge": {
        entity_id: "radio_frequency.garage_bridge",
        state: minutesAgo(47),
        attributes: {
          friendly_name: "Garage bridge Transmitter",
          device_class: "transmitter",
        },
      },
      "radio_frequency.garage_bridge_receiver": {
        entity_id: "radio_frequency.garage_bridge_receiver",
        state: minutesAgo(12),
        attributes: {
          friendly_name: "Garage bridge Receiver",
          device_class: "receiver",
        },
      },
      "radio_frequency.shed_bridge": {
        entity_id: "radio_frequency.shed_bridge",
        state: "unknown",
        attributes: {
          friendly_name: "Shed bridge Transmitter",
          device_class: "transmitter",
        },
      },
    }),
  backendTranslations: {
    entity_component: {
      "component.radio_frequency.entity_component.transmitter.name":
        "Radio frequency transmitter",
      "component.radio_frequency.entity_component.receiver.name":
        "Radio frequency receiver",
    },
  },
};
