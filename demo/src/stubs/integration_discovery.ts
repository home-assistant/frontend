import type { ConfigEntry } from "../../../src/data/config_entries";
import type { ConfigFlowInProgressMessage } from "../../../src/data/config_flow";
import type { DataEntryFlowProgress } from "../../../src/data/data_entry_flow";
import type {
  Brands,
  IntegrationDescriptions,
} from "../../../src/data/integrations";
import type { MockHomeAssistant } from "../../../src/fake_data/provide_hass";

// Devices Home Assistant found on its own, waiting to be set up or ignored
const discoveredFlows: DataEntryFlowProgress[] = [
  // Not a discovery: the Hue bridge needs to be authenticated again
  {
    flow_id: "flow-hue-reauth",
    handler: "hue",
    step_id: "reauth_confirm",
    context: {
      source: "reauth",
      entry_id: "mock-hue",
      unique_id: "001788fffe4a5b6c",
      title_placeholders: { name: "Philips Hue" },
    },
  },
  {
    flow_id: "flow-sonos-kitchen",
    handler: "sonos",
    step_id: "discovery_confirm",
    context: {
      source: "zeroconf",
      unique_id: "RINCON_48A6B8F2C3D401400",
      title_placeholders: { name: "Kitchen speaker", host: "192.168.1.42" },
    },
  },
  {
    flow_id: "flow-esphome-air",
    handler: "esphome",
    step_id: "discovery_confirm",
    context: {
      source: "zeroconf",
      unique_id: "a4:cf:12:9e:3b:10",
      title_placeholders: {
        name: "Living room air sensor",
        host: "192.168.1.57",
      },
    },
  },
  {
    flow_id: "flow-shelly-plug",
    handler: "shelly",
    step_id: "confirm_discovery",
    context: {
      source: "zeroconf",
      unique_id: "shellyplusplugs-e465b8a1",
      title_placeholders: { name: "Shelly Plus Plug S", host: "192.168.1.88" },
    },
  },
  {
    flow_id: "flow-cast-tv",
    handler: "cast",
    step_id: "confirm",
    context: {
      source: "zeroconf",
      unique_id: "cast-living-room-tv",
      title_placeholders: { name: "Living room TV" },
    },
  },
  {
    flow_id: "flow-switchbot-bot",
    handler: "switchbot",
    step_id: "confirm",
    context: {
      source: "bluetooth",
      unique_id: "E4:F1:3A:22:9C:01",
      title_placeholders: { name: "Bot 9C01" },
    },
  },
];

const ignoredEntry = (
  entryId: string,
  domain: string,
  title: string
): ConfigEntry => ({
  entry_id: entryId,
  domain,
  title,
  source: "ignore",
  state: "not_loaded",
  supports_options: false,
  supports_remove_device: false,
  supports_unload: false,
  supports_reconfigure: false,
  supported_subentry_types: {},
  num_subentries: 0,
  pref_disable_new_entities: false,
  pref_disable_polling: false,
  disabled_by: null,
  reason: null,
  error_reason_translation_domain: null,
  error_reason_translation_key: null,
  error_reason_translation_placeholders: null,
});

export const disabledConfigEntries: ConfigEntry[] = [
  {
    ...ignoredEntry("disabled-tado", "tado", "Home"),
    source: "user",
    disabled_by: "user",
  },
  {
    ...ignoredEntry("disabled-netatmo", "netatmo", "Netatmo"),
    source: "user",
    disabled_by: "user",
  },
];

// Set up, but failing
export const failedConfigEntries: ConfigEntry[] = [
  {
    ...ignoredEntry("failed-ecobee", "ecobee", "ecobee"),
    source: "user",
    state: "setup_error",
    reason: "Invalid API key",
  },
];

export const ignoredConfigEntries: ConfigEntry[] = [
  ignoredEntry("ignored-apple-tv", "apple_tv", "Bedroom Apple TV"),
  ignoredEntry("ignored-wled", "wled", "Desk light strip"),
];

export const discoveryBackendTranslations: Record<string, string> = {
  ...Object.fromEntries(
    discoveredFlows.map((flow) => [
      `component.${flow.handler}.config.step.${flow.step_id}.description`,
      "Do you want to set up {name}?",
    ])
  ),
  "component.hue.config.step.reauth_confirm.description":
    "Press the button on the bridge to link {name} again.",
  "component.sonos.title": "Sonos",
  "component.esphome.title": "ESPHome",
  "component.shelly.title": "Shelly",
  "component.cast.title": "Google Cast",
  "component.switchbot.title": "SwitchBot Bluetooth",
  "component.apple_tv.title": "Apple TV",
  "component.wled.title": "WLED",
  "component.tado.title": "tado°",
  "component.ecobee.title": "ecobee",
  "component.netatmo.title": "Netatmo",
  "component.hue.title": "Philips Hue",
  "component.met.title": "Meteorologisk institutt (Met.no)",
  "component.co2signal.title": "Electricity Maps",
  "component.zha.title": "Zigbee Home Automation",
  "component.zwave_js.title": "Z-Wave",
  "component.matter.title": "Matter",
  "component.mqtt.title": "MQTT",
  "component.thread.title": "Thread",
  "component.otbr.title": "Open Thread Border Router",
  "component.bluetooth.title": "Bluetooth",
  "component.broadlink.title": "Broadlink",
  "component.fronius.title": "Fronius",
  "component.flexit.title": "Flexit",
  "component.mcp_server.title": "Model Context Protocol Server",
  "component.chirpstack.title": "ChirpStack",
  "component.solaredge_modbus.title": "SolarEdge Modbus",
  "component.sensecap_lorawan.title": "SenseCAP LoRaWAN",
  "component.thethingsnetwork_lorawan.title": "The Things Network LoRaWAN",
};

const hub = (name: string, extra = {}) => ({
  name,
  integration_type: "hub" as const,
  config_flow: true,
  iot_class: "local_push",
  ...extra,
});

const brands: Brands = {
  apple: {
    name: "Apple",
    integrations: {
      apple_tv: hub("Apple TV"),
      homekit_controller: hub("HomeKit Device"),
      icloud: hub("Apple iCloud", { iot_class: "cloud_polling" }),
    },
  },
  bluetooth: hub("Bluetooth"),
  broadlink: hub("Broadlink"),
  co2signal: hub("Electricity Maps", { iot_class: "cloud_polling" }),
  ecobee: hub("ecobee", { iot_class: "cloud_polling" }),
  esphome: hub("ESPHome"),
  fronius: hub("Fronius"),
  google: {
    name: "Google",
    integrations: {
      cast: hub("Google Cast"),
      nest: hub("Google Nest", { iot_class: "cloud_push" }),
      google_assistant: hub("Google Assistant", { iot_class: "cloud_push" }),
    },
  },
  hue: hub("Philips Hue"),
  ikea: {
    name: "IKEA",
    iot_standards: ["zigbee", "matter"],
    integrations: { tradfri: hub("IKEA TRÅDFRI") },
  },
  matter: hub("Matter"),
  met: hub("Meteorologisk institutt (Met.no)", { iot_class: "cloud_polling" }),
  mqtt: hub("MQTT"),
  netatmo: hub("Netatmo", { iot_class: "cloud_polling" }),
  shelly: hub("Shelly"),
  sonos: hub("Sonos"),
  switchbot: {
    name: "SwitchBot",
    integrations: {
      switchbot: hub("SwitchBot Bluetooth"),
      switchbot_cloud: hub("SwitchBot Cloud", { iot_class: "cloud_polling" }),
    },
  },
  tado: hub("tado°", { iot_class: "cloud_polling" }),
  tplink: hub("TP-Link Smart Home"),
  wled: hub("WLED"),
  zha: hub("Zigbee Home Automation"),
  zwave_js: hub("Z-Wave"),
};

const flowListeners = new Set<
  (updates: ConfigFlowInProgressMessage[]) => void
>();

export const mockIntegrationDiscovery = (hass: MockHomeAssistant) => {
  hass.mockWS("integration/descriptions", (): IntegrationDescriptions => ({
    core: {
      integration: brands,
      helper: {},
      translated_name: [],
    },
    custom: { integration: {}, helper: {} },
  }));

  hass.mockWS("config_entries/flow/progress", () => [...discoveredFlows]);

  hass.mockWS(
    "config_entries/flow/subscribe",
    (
      _msg,
      _hass,
      onChange?: (updates: ConfigFlowInProgressMessage[]) => void
    ) => {
      if (onChange) {
        flowListeners.add(onChange);
        onChange(
          discoveredFlows.map((flow) => ({
            type: null,
            flow_id: flow.flow_id,
            flow,
          }))
        );
      }
      return () => {
        if (onChange) {
          flowListeners.delete(onChange);
        }
      };
    }
  );

  hass.mockWS(
    "config_entries/ignore_flow",
    (msg: { flow_id: string; title: string }) => {
      const index = discoveredFlows.findIndex(
        (flow) => flow.flow_id === msg.flow_id
      );
      if (index === -1) {
        return null;
      }
      const [flow] = discoveredFlows.splice(index, 1);
      ignoredConfigEntries.push(
        ignoredEntry(`ignored-${flow.flow_id}`, flow.handler, msg.title)
      );
      flowListeners.forEach((listener) =>
        listener([{ type: "removed", flow_id: flow.flow_id }])
      );
      return null;
    }
  );

  // The first step of a discovered flow: confirm the device
  hass.mockAPI(/config\/config_entries\/flow\/.+/, (_hass, method, path) => {
    const flow = discoveredFlows.find(
      (item) => item.flow_id === path.split("/").pop()
    );
    if (method !== "GET" || !flow) {
      return undefined;
    }
    return {
      type: "form",
      flow_id: flow.flow_id,
      handler: flow.handler,
      step_id: flow.step_id,
      data_schema: [],
      errors: {},
      description_placeholders: flow.context.title_placeholders,
      last_step: true,
    };
  });

  hass.mockAPI(/config\/config_entries\/entry\/.+/, (_hass, method, path) => {
    if (method !== "DELETE") {
      return undefined;
    }
    const entryId = path.split("/").pop();
    const index = ignoredConfigEntries.findIndex(
      (entry) => entry.entry_id === entryId
    );
    if (index !== -1) {
      ignoredConfigEntries.splice(index, 1);
    }
    return { require_restart: false };
  });
};
