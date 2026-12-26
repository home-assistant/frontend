import { startOfToday } from "date-fns";
import {
  EMPTY_PREFERENCES,
  type EnergyPreferences,
} from "../../../../../src/data/energy";
import { StatisticMeanType } from "../../../../../src/data/recorder";
import type { AssistPipeline } from "../../../../../src/data/assist_pipeline";
import type { ConfigEntry } from "../../../../../src/data/config_entries";
import type {
  EntityRegistryEntry,
  ExtEntityRegistryEntry,
} from "../../../../../src/data/entity/entity_registry";
import type { LovelaceRawConfig } from "../../../../../src/data/lovelace/config/types";
import type {
  HassioHostInfo,
  HostDisksUsage,
} from "../../../../../src/data/hassio/host";
import type { MediaPlayerItem } from "../../../../../src/data/media-player";
import type { SupervisorMounts } from "../../../../../src/data/supervisor/mounts";
import type { SerialPortUsage } from "../../../../../src/data/usb";
import {
  WeatherEntityFeature,
  type ForecastEvent,
} from "../../../../../src/data/weather";
import type { MockHomeAssistant } from "../../../../../src/fake_data/provide_hass";
import type { LoggedError } from "../../../../../src/data/system_log";
import type { IntegrationManifest } from "../../../../../src/data/integration";
import { manifest } from "../../../../../demo/src/stubs/manifest";

declare global {
  interface Window {
    resolveReportManifest?: () => void;
  }
}

export type Scenario = (hass: MockHomeAssistant) => Promise<void> | void;

// ── Individual scenarios ───────────────────────────────────────────────────

const defaultScenario: Scenario = async (_hass) => {
  // Default: admin user, light theme — nothing extra to do, ha-test.ts sets
  // everything up already.
};

const nonAdminScenario: Scenario = async (hass) => {
  hass.updateHass({
    user: {
      ...hass.user!,
      is_admin: false,
      is_owner: false,
    },
  });
};

const darkThemeScenario: Scenario = async (hass) => {
  // Force dark mode by setting selectedTheme.dark = true.
  // _applyTheme() reads selectedTheme.dark to determine darkMode; setting
  // themes.darkMode directly gets overwritten when hassConnected() fires.
  hass.updateHass({
    selectedTheme: {
      theme: hass.selectedTheme?.theme ?? "default",
      dark: true,
    },
  });
};

const customThemeScenario: Scenario = async (hass) => {
  hass.mockTheme({
    "primary-color": "#e91e63",
    "accent-color": "#ff5722",
  });
};

const lightMoreInfoScenario: Scenario = async (hass) => {
  // Make sure we have a light entity available (sections config adds them, but
  // this ensures it exists synchronously for tests that load mid-init).
  hass.addEntities([
    {
      entity_id: "light.test_light",
      state: "on",
      attributes: {
        friendly_name: "Test Light",
        supported_features: 44,
        supported_color_modes: ["brightness", "color_temp", "xy"],
        color_mode: "brightness",
        brightness: 200,
        min_mireds: 153,
        max_mireds: 500,
      },
    },
  ]);

  // The base entity registry stub only mocks the list/get_entries commands, so
  // the more-info settings view falls back to its "no unique ID" warning. Mock
  // the single-entry lookup (config/entity_registry/get) so the settings view
  // renders the real entity-registry-settings panel.
  const registryEntry: ExtEntityRegistryEntry = {
    created_at: 0,
    modified_at: 0,
    id: "test_light",
    entity_id: "light.test_light",
    unique_id: "test_light_unique_id",
    name: null,
    icon: null,
    platform: "demo",
    config_entry_id: null,
    config_subentry_id: null,
    device_id: null,
    area_id: null,
    labels: [],
    disabled_by: null,
    hidden_by: null,
    entity_category: null,
    has_entity_name: false,
    original_name: "Test Light",
    options: null,
    categories: {},
    capabilities: {},
    aliases: [],
  };
  hass.mockWS("config/entity_registry/get", () => registryEntry);
};

const weatherMoreInfoScenario: Scenario = (hass) => {
  hass.addEntities([
    {
      entity_id: "weather.test_weather",
      state: "sunny",
      attributes: {
        friendly_name: "Test Weather",
        supported_features:
          WeatherEntityFeature.FORECAST_DAILY +
          WeatherEntityFeature.FORECAST_HOURLY,
        precipitation_unit: "mm",
        pressure_unit: "hPa",
        temperature: 20,
        temperature_unit: "°C",
        visibility_unit: "km",
        wind_speed_unit: "km/h",
      },
    },
  ]);

  hass.mockWS("weather/subscribe_forecast", (message, _hass, onChange) => {
    onChange?.({
      type: message.forecast_type,
      forecast: [
        {
          datetime: "2026-08-13T10:00:00Z",
          temperature: 20,
          condition: "sunny",
        },
        {
          datetime: "2026-08-13T11:00:00Z",
          temperature: 21,
          condition: "sunny",
        },
        {
          datetime: "2026-08-13T12:00:00Z",
          temperature: 22,
          condition: "sunny",
        },
      ],
    } satisfies ForecastEvent);
    return () => undefined;
  });
};

const quickSearchAssistScenario: Scenario = async (hass) => {
  const pipeline: AssistPipeline = {
    id: "test-pipeline",
    name: "Test Assist",
    language: "en",
    conversation_engine: "conversation.home_assistant",
    conversation_language: "en",
    stt_engine: null,
    stt_language: null,
    tts_engine: null,
    tts_language: null,
    tts_voice: null,
    wake_word_entity: null,
    wake_word_id: null,
    prefer_local_intents: false,
  };

  hass.updateHass({
    config: {
      ...hass.config,
      components: [...hass.config.components, "conversation"],
    },
    enableShortcuts: true,
  });
  hass.mockWS("assist_pipeline/pipeline/list", () => ({
    pipelines: [pipeline],
    preferred_pipeline: pipeline.id,
  }));
  hass.mockWS("assist_pipeline/pipeline/get", () => pipeline);
  hass.mockWS("assist_pipeline/run", (message) => {
    window.__assistRun = message;
    return () => undefined;
  });
};

const addLaunchScreen = () => {
  const launchScreen = document.createElement("div");
  launchScreen.id = "ha-launch-screen";
  document.body.prepend(launchScreen);
};

const delayedLovelaceScenario: Scenario = (hass) => {
  addLaunchScreen();

  const config: LovelaceRawConfig = {
    views: [
      {
        title: "Home",
        cards: [{ type: "markdown", content: "Dashboard ready" }],
      },
    ],
  };
  let resolveConfig: ((config: LovelaceRawConfig) => void) | undefined;
  const configPromise = new Promise<LovelaceRawConfig>((resolve) => {
    resolveConfig = resolve;
  });

  window.resolveLovelaceConfig = () => resolveConfig?.(config);
  hass.mockWS("lovelace/config", () => configPromise);
};

const delayedGeneratedDashboardScenario: Scenario = (hass) => {
  addLaunchScreen();

  const loadFragmentTranslation = hass.loadFragmentTranslation;
  let resolveTranslation: (() => void) | undefined;
  const translationReady = new Promise<void>((resolve) => {
    resolveTranslation = resolve;
  });

  hass.loadFragmentTranslation = async (fragment) => {
    if (fragment === "lovelace") {
      await translationReady;
    }
    return loadFragmentTranslation(fragment);
  };
  window.resolveGeneratedDashboard = resolveTranslation;
};

const delayedCalendarScenario: Scenario = (hass) => {
  addLaunchScreen();

  let resolveRegistry: ((entries: EntityRegistryEntry[]) => void) | undefined;
  const registryPromise = new Promise<EntityRegistryEntry[]>((resolve) => {
    resolveRegistry = resolve;
  });

  window.resolveCalendarRegistry = () => resolveRegistry?.([]);
  hass.mockWS("config/entity_registry/list", () => registryPromise);
};

const delayedIntegrationsScenario: Scenario = (hass) => {
  addLaunchScreen();

  hass.mockWS(
    "config_entries/subscribe",
    (_msg, _currentHass, onChange?: (updates: unknown[]) => void) => {
      window.resolveConfigEntries = () => onChange?.([]);
      return () => undefined;
    }
  );
  hass.mockWS(
    "config_entries/flow/subscribe",
    (_msg, _currentHass, onChange?: (updates: unknown[]) => void) => {
      window.resolveConfigEntriesInProgress = () => onChange?.([]);
      return () => undefined;
    }
  );
};

const delayedConnectivityScenario: Scenario = (hass) => {
  addLaunchScreen();

  const { promise, resolve } = Promise.withResolvers<ConfigEntry[]>();

  window.resolveConnectivityConfigEntries = () => resolve([]);
  hass.mockWS("config_entries/get", () => promise);
};

const delayedSerialScenario: Scenario = (hass) => {
  addLaunchScreen();

  const { promise, resolve } = Promise.withResolvers<SerialPortUsage[]>();

  window.resolveSerialPorts = () => resolve([]);
  hass.mockWS("usb/list_serial_ports", () => promise);
};

const delayedStorageScenario: Scenario = (hass) => {
  addLaunchScreen();

  const hostInfo: HassioHostInfo = {
    agent_version: "1.8.0",
    chassis: "embedded",
    cpe: "cpe:2.3:o:home-assistant:haos:18.2:*:production:*:*:*:aarch64:*",
    deployment: "production",
    disk_life_time: 6,
    disk_free: 22.3,
    disk_total: 31.2,
    disk_used: 8.9,
    features: ["mount"],
    hostname: "homeassistant",
    kernel: "6.12.48-haos",
    operating_system: "Home Assistant OS 18.2",
    boot_timestamp: 1751932800000000,
    startup_time: 12.4,
  };
  let resolveHostInfo: ((info: HassioHostInfo) => void) | undefined;
  const hostInfoPromise = new Promise<HassioHostInfo>((resolve) => {
    resolveHostInfo = resolve;
  });

  window.resolveStorageHostInfo = () => resolveHostInfo?.(hostInfo);
  hass.mockWS("supervisor/api", (msg) => {
    if (msg.endpoint === "/host/info") {
      return hostInfoPromise;
    }
    if (msg.endpoint === "/host/disks/default/usage") {
      return {
        id: "root",
        label: "Total",
        total_bytes: 31200000000,
        used_bytes: 8900000000,
        children: [],
      } satisfies HostDisksUsage;
    }
    if (msg.endpoint === "/mounts") {
      return {
        default_backup_mount: null,
        mounts: [],
      } satisfies SupervisorMounts;
    }
    return Promise.reject(`${msg.method} ${msg.endpoint} is not implemented`);
  });
};

const mediaBrowserRoot: MediaPlayerItem = {
  title: "Media",
  media_content_id: "media-source://media_source",
  media_content_type: "app",
  media_class: "directory",
  can_play: false,
  can_expand: true,
  can_search: false,
  children: [],
};

const mediaGridScenario =
  (mediaClass: "artist" | "movie"): Scenario =>
  (hass) => {
    hass.mockWS("media_source/browse_media", () => ({
      ...mediaBrowserRoot,
      children_media_class: mediaClass,
      children: Array.from({ length: 6 }, (_, index) => ({
        title: `Example ${index + 1}`,
        media_content_id: String(index),
        media_content_type: mediaClass,
        media_class: mediaClass,
        can_play: false,
        can_expand: true,
        can_search: false,
      })),
    }));
  };

const delayedMediaBrowseScenario: Scenario = (hass) => {
  addLaunchScreen();

  let resolveBrowse: ((item: MediaPlayerItem) => void) | undefined;
  const browsePromise = new Promise<MediaPlayerItem>((resolve) => {
    resolveBrowse = resolve;
  });

  window.resolveMediaBrowse = () => resolveBrowse?.(mediaBrowserRoot);
  hass.mockWS("media_source/browse_media", () => browsePromise);
};

const delayedMediaBrowseErrorScenario: Scenario = (hass) => {
  addLaunchScreen();

  let rejectBrowse:
    ((reason: { code: string; message: string }) => void) | undefined;
  const browsePromise = new Promise<MediaPlayerItem>((_resolve, reject) => {
    rejectBrowse = reject;
  });

  window.rejectMediaBrowse = () =>
    rejectBrowse?.({ code: "unknown_error", message: "Browse failed" });
  hass.mockWS("media_source/browse_media", () => browsePromise);
};

const automationEditorScenario: Scenario = async (hass) => {
  // A direct load of an automation route otherwise races the config panel
  // translations that the editor's buttons and dialogs are named by.
  await hass.loadFragmentTranslation("config");
  // Like a default install, so creating an automation starts in the dialog
  // that also offers blueprints.
  hass.updateHass({
    config: {
      ...hass.config,
      components: [...hass.config.components, "blueprint"],
    },
  });
};

const systemLogReportingScenario: Scenario = async (hass) => {
  await hass.loadFragmentTranslation("config");
  hass.updateHass({
    config: {
      ...hass.config,
      components: [...hass.config.components, "system_health"],
    },
  });

  const entries: Pick<
    LoggedError,
    "name" | "message" | "source" | "exception"
  >[] = [
    {
      name: "frontend.js.modern.202609180",
      message: [
        "Uncaught error from Firefox 140.0 on Linux\nTypeError: Report fixture failed\nrender@src/example.ts:10:2",
        "Another occurrence: café & ? # %\n```",
      ],
      source: ["components/system_log/__init__.py", 350],
      exception: "",
    },
    {
      name: "homeassistant.components.hue",
      message: ["Built-in integration error"],
      source: ["components/hue/light.py", 20],
      exception:
        "Traceback (most recent call last):\nValueError: Invalid light",
    },
    {
      name: "homeassistant.core",
      message: ["General Core error"],
      source: ["core.py", 50],
      exception: "RuntimeError: Test error",
    },
    {
      name: "third_party_library",
      message: ["Error with relative integration source"],
      source: ["components/hue/light.py", 21],
      exception: "ValueError: Invalid response",
    },
    {
      name: "custom_components.example",
      message: ["Custom integration error"],
      source: ["custom_components/example/sensor.py", 30],
      exception: "ValueError: Custom fixture",
    },
    ...[
      { domain: "no_tracker", message: "Missing tracker error" },
      { domain: "unsafe_tracker", message: "Unsafe tracker error" },
      { domain: "delayed_manifest", message: "Delayed manifest error" },
    ].map(
      ({
        domain,
        message,
      }): Pick<LoggedError, "name" | "message" | "source" | "exception"> => ({
        name: `custom_components.${domain}`,
        message: [message],
        source: [`custom_components/${domain}/sensor.py`, 30],
        exception: "",
      })
    ),
    {
      name: "homeassistant.components.overridden",
      message: ["Custom override error"],
      source: ["components/overridden/sensor.py", 30],
      exception: "",
    },
    {
      name: "homeassistant.components.failed_manifest",
      message: ["Failed manifest error"],
      source: ["components/failed_manifest/sensor.py", 30],
      exception: "",
    },
  ];

  hass.mockWS("system_log/list", () =>
    entries.map((entry): LoggedError => ({
      ...entry,
      level: "error",
      count: 1,
      timestamp: 1789760000,
      first_occurred: 1789760000,
    }))
  );
  hass.mockWS("manifest/get", ({ integration }: { integration: string }) => {
    switch (integration) {
      case "failed_manifest":
        return Promise.reject(new Error("Manifest unavailable"));
      case "delayed_manifest":
        return new Promise<IntegrationManifest>((resolve) => {
          window.resolveReportManifest = () =>
            resolve(
              manifest(integration, "Delayed integration", {
                is_built_in: false,
                issue_tracker: "https://example.com/delayed/issues",
              })
            );
        });
      case "example":
      case "overridden":
        return manifest(integration, "Custom example", {
          is_built_in: false,
          issue_tracker: "https://example.com/issues?project=example",
        });
      case "no_tracker":
        return manifest(integration, "Missing tracker", { is_built_in: false });
      case "unsafe_tracker":
        return manifest(integration, "Unsafe tracker", {
          is_built_in: false,
          issue_tracker: "data:text/html,unsafe",
        });
      default:
        return manifest(
          integration,
          integration === "hue" ? "Philips Hue" : integration
        );
    }
  });
};

// Heat-only preferences exercise the dashboard without electricity sources.
const energyHeatScenario = (
  hass: MockHomeAssistant,
  sources?: EnergyPreferences["sources"],
  devices: EnergyPreferences["devices"] = []
): void => {
  let prefs: EnergyPreferences = {
    ...EMPTY_PREFERENCES,
    devices,
    sources: sources ?? [
      {
        resource: "heat",
        type: "meter",
        stat_energy_from: "sensor.district_heat",
        number_energy_price: 0.12,
        entity_energy_price: null,
        stat_cost: null,
      },
    ],
  };
  hass.addEntities([
    {
      entity_id: "sensor.district_heat",
      state: "12",
      attributes: {
        friendly_name: "District heating",
        device_class: "energy",
        state_class: "total_increasing",
        unit_of_measurement: "GJ",
      },
    },
  ]);
  hass.addEntities([
    {
      entity_id: "sensor.district_heat_power",
      state: "3.5",
      attributes: {
        friendly_name: "District heating power",
        device_class: "power",
        state_class: "measurement",
        unit_of_measurement: "kW",
      },
    },
  ]);
  const metadata = [
    "sensor.district_heat",
    "district:heat",
    "district:cost",
    "sensor.district_heat_cost",
  ].map((id) => ({
    statistic_id: id,
    source: id.includes(":") ? "district" : "recorder",
    name:
      id === "district:heat"
        ? "External heat"
        : id === "district:cost"
          ? "External heat cost"
          : null,
    statistics_unit_of_measurement: id.endsWith("cost") ? "EUR" : "GJ",
    unit_class: id.endsWith("cost") ? null : "energy",
    mean_type: StatisticMeanType.NONE,
    has_sum: true,
  }));
  metadata.push({
    statistic_id: "sensor.district_heat_power",
    source: "recorder",
    name: null,
    statistics_unit_of_measurement: "kW",
    unit_class: "power",
    mean_type: StatisticMeanType.ARITHMETIC,
    has_sum: false,
  });
  hass.mockWS("energy/get_prefs", () => prefs);
  hass.mockWS("energy/save_prefs", (msg) => {
    prefs = { ...prefs, sources: msg.sources };
    return prefs;
  });
  hass.mockWS("energy/info", () => ({
    cost_sensors: { "sensor.district_heat": "sensor.district_heat_cost" },
    fixed_cost_sensors: {},
    solar_forecast_domains: [],
  }));
  hass.mockWS("energy/validate", () => ({
    sources: prefs.sources.map(() => []),
    devices: [],
    fixed_costs: [],
  }));
  hass.mockWS("recorder/list_statistic_ids", () => metadata);
  hass.mockWS("recorder/get_statistics_metadata", ({ statistic_ids }) =>
    metadata.filter((m) => statistic_ids.includes(m.statistic_id))
  );
  hass.mockWS("sensor/device_class_convertible_units", () => ({
    units: ["Wh", "kWh", "MWh", "GJ"],
  }));
  hass.mockWS(
    "recorder/statistics_during_period",
    ({ statistic_ids, start_time }) =>
      Object.fromEntries(
        statistic_ids.map((id: string) => {
          const start = new Date(start_time ?? startOfToday()).getTime();
          const previous = start < startOfToday().getTime();
          const change = id.endsWith("cost")
            ? previous
              ? 9
              : 12
            : previous
              ? 75
              : 100;
          return [
            id,
            [
              {
                start,
                end: start + 3600000,
                change,
                sum: change,
                state: change,
                last_reset: null,
                mean: null,
                min: null,
                max: null,
              },
            ],
          ];
        })
      )
  );
};

const energyHeatNowScenario = (hass: MockHomeAssistant): void => {
  energyHeatScenario(
    hass,
    [
      {
        resource: "heat",
        type: "meter",
        stat_energy_from: "sensor.district_heat",
        stat_rate: "sensor.district_heat_power",
      },
    ],
    [
      {
        resource: "heat",
        stat_consumption: "sensor.space_heating_energy",
        stat_rate: "sensor.space_heating_power",
        name: "Space heating",
      },
      {
        resource: "heat",
        stat_consumption: "sensor.hot_water_energy",
        stat_rate: "sensor.hot_water_power",
        name: "Hot water",
      },
    ]
  );
  hass.addEntities([
    {
      entity_id: "sensor.space_heating_power",
      state: "2500",
      attributes: {
        friendly_name: "Space heating",
        device_class: "power",
        state_class: "measurement",
        unit_of_measurement: "W",
      },
    },
    {
      entity_id: "sensor.hot_water_power",
      state: "0.5",
      attributes: {
        friendly_name: "Hot water",
        device_class: "power",
        state_class: "measurement",
        unit_of_measurement: "kW",
      },
    },
  ]);
};

// ── Registry ──────────────────────────────────────────────────────────────

export const scenarios: Record<string, Scenario> = {
  default: defaultScenario,
  "energy-heat": energyHeatScenario,
  "energy-heat-now": energyHeatNowScenario,
  "energy-heat-external": (hass) =>
    energyHeatScenario(hass, [
      {
        resource: "heat",
        type: "meter",
        stat_energy_from: "district:heat",
        stat_cost: "district:cost",
        entity_energy_price: "sensor.heat_price",
        number_energy_price: 0.12,
      },
    ]),
  "automation-editor": automationEditorScenario,
  "non-admin": nonAdminScenario,
  "dark-theme": darkThemeScenario,
  "custom-theme": customThemeScenario,
  "delayed-calendar": delayedCalendarScenario,
  "delayed-connectivity": delayedConnectivityScenario,
  "delayed-generated-dashboard": delayedGeneratedDashboardScenario,
  "delayed-integrations": delayedIntegrationsScenario,
  "media-grid-artists": mediaGridScenario("artist"),
  "media-grid-movies": mediaGridScenario("movie"),
  "delayed-media-browse": delayedMediaBrowseScenario,
  "delayed-media-browse-error": delayedMediaBrowseErrorScenario,
  "delayed-serial": delayedSerialScenario,
  "delayed-storage": delayedStorageScenario,
  "light-more-info": lightMoreInfoScenario,
  "weather-more-info": weatherMoreInfoScenario,
  "quick-search-assist": quickSearchAssistScenario,
  "hidden-view": (hass) => {
    hass.mockWS("lovelace/config", () => ({
      views: [
        {
          title: "Home",
          path: "home",
          badges: [
            {
              type: "shortcut",
              text: "Open cameras",
              tap_action: {
                action: "navigate",
                navigation_path: "/lovelace/cameras",
              },
            },
          ],
        },
        { title: "Cameras", path: "cameras", visible: false, cards: [] },
      ],
    }));
  },
  "delayed-lovelace": delayedLovelaceScenario,
  "system-log-reporting": systemLogReportingScenario,
};
