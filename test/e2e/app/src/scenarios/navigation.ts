import { decodeQueryParams } from "../../../../../src/common/url/query-params";
import type { DashboardNavigationConfig } from "../../../../../src/data/lovelace/config/navigation-settings";
import type { LovelaceConfig } from "../../../../../src/data/lovelace/config/types";
import type { LovelaceViewConfig } from "../../../../../src/data/lovelace/config/view";
import type {
  LovelaceDashboardMutableParams,
  LovelaceStorageDashboard,
} from "../../../../../src/data/lovelace/dashboard";
import type { MockHomeAssistant } from "../../../../../src/fake_data/provide_hass";
import type { Panels } from "../../../../../src/types";

// Each prefix starts with an icon, an icon and label, and a text-only tab.
const views: LovelaceViewConfig[] = [
  { path: "home", title: "Overview", icon: "mdi:home" },
  {
    path: "living-room",
    title: "Living room",
    icon: "mdi:sofa",
    show_icon_and_title: true,
  },
  { path: "kitchen", title: "Kitchen" },
  { path: "bedroom", title: "Bedroom", icon: "mdi:bed" },
  {
    path: "garden",
    title: "Garden",
    icon: "mdi:flower",
    show_icon_and_title: true,
  },
  { path: "lights", title: "Lights" },
  {
    path: "temperature",
    title: "Temperature and humidity",
    icon: "mdi:thermometer",
    show_icon_and_title: true,
  },
  { path: "security", title: "Security", icon: "mdi:shield-home" },
  { path: "garage", title: "Garage", icon: "mdi:garage" },
  { path: "office", title: "Office" },
  {
    path: "energy",
    title: "Energy",
    icon: "mdi:lightning-bolt",
    show_icon_and_title: true,
  },
  { path: "weather", title: "Weather", icon: "mdi:weather-partly-cloudy" },
  { path: "dining-room", title: "Dining room" },
  { path: "media", title: "Media", icon: "mdi:television" },
  { path: "nursery", title: "Nursery" },
  { path: "music", title: "Music", icon: "mdi:music" },
  { path: "porch", title: "Porch" },
  { path: "laundry", title: "Laundry", icon: "mdi:washing-machine" },
  { path: "workshop", title: "Workshop" },
  {
    path: "guest-room",
    title: "Guest room",
    icon: "mdi:bed-outline",
    show_icon_and_title: true,
  },
];

const visibilityViews: LovelaceViewConfig[] = [
  ...views.slice(0, 3),
  { path: "hidden", title: "Hidden", visible: false },
  { path: "restricted", title: "Restricted", visible: [{ user: "other" }] },
  {
    path: "details",
    title: "Details",
    subview: true,
    back_path: "/lovelace/home",
  },
];

const section = (
  heading: string,
  icon: string,
  tiles: [entity: string, name: string, color?: string][]
) => ({
  type: "grid",
  cards: [
    { type: "heading", heading, icon },
    ...tiles.map(([entity, name, color]) => ({
      type: "tile",
      entity,
      name,
      color,
    })),
  ],
});

// Keep the same native cards on every view so a change of tab can't move the
// first row. The app harness already provides these demo entities.
const withSections = (view: LovelaceViewConfig): LovelaceViewConfig => ({
  ...view,
  type: "sections",
  sections: [
    section("Living room", "mdi:sofa", [
      ["light.floor_lamp", "Floor lamp"],
      ["light.living_room_spotlights", "Spotlights"],
      ["sensor.living_room_temperature", "Temperature", "deep-orange"],
      ["sensor.living_room_humidity", "Humidity", "indigo"],
      ["light.bar_lamp", "Bar lamp"],
      ["cover.living_room_garden_shutter", "Blinds"],
    ]),
    section("Kitchen", "mdi:fridge", [
      ["light.kitchen_spotlights", "Spotlights"],
      ["light.worktop_spotlights", "Worktop"],
      ["binary_sensor.kitchen_motion", "Motion", "blue"],
      ["binary_sensor.fridge_door", "Fridge door"],
      ["cover.kitchen_shutter", "Shutter"],
      ["media_player.kitchen_nest_audio", "Speaker"],
    ]),
    section("Garden", "mdi:tree", [
      ["light.outdoor_light", "Porch light"],
      ["light.flood_light", "Floodlight"],
      ["sensor.outdoor_temperature", "Temperature", "deep-orange"],
      ["sensor.outdoor_humidity", "Humidity", "indigo"],
      ["binary_sensor.outdoor_motion_sensor_motion", "Motion"],
      ["sensor.outdoor_motion_sensor_illuminance", "Illuminance", "amber"],
    ]),
    section("Energy", "mdi:transmission-tower", [
      ["sensor.electric_meter_power", "Power", "deep-orange"],
      ["sensor.eletric_meter_voltage", "Voltage", "deep-orange"],
      ["binary_sensor.tesla_wall_connector_vehicle_connected", "EV charger"],
      ["sensor.tesla_wall_connector_session_energy", "Last charge", "green"],
      ["sensor.electricity_maps_grid_fossil_fuel_percentage", "Fossil fuels"],
      ["sensor.electricity_maps_co2_intensity", "CO₂ intensity", "green"],
    ]),
  ],
});

// Unlike the geometry fixtures, give each icon a distinct destination so a
// participant can still verify their choice once the confirmation disappears.
const iconViews = (): LovelaceViewConfig[] => {
  const overview = withSections(views[0]);
  const [livingRoom, kitchen, garden, energy] = structuredClone(
    overview.sections!
  );
  return [
    overview,
    {
      path: "kitchen",
      title: "Kitchen",
      icon: "mdi:lightbulb",
      sections: [kitchen],
    },
    {
      path: "living-room",
      title: "Living room",
      icon: "mdi:sofa",
      sections: [livingRoom],
    },
    { path: "garden", title: "Garden", icon: "mdi:flower", sections: [garden] },
    {
      path: "climate",
      title: "Temperature and humidity",
      icon: "mdi:thermometer",
      sections: [
        section("Temperature", "mdi:thermometer", [
          ["sensor.living_room_temperature", "Living room", "deep-orange"],
          ["sensor.outdoor_temperature", "Garden", "deep-orange"],
        ]),
        section("Humidity", "mdi:water-percent", [
          ["sensor.living_room_humidity", "Living room", "indigo"],
          ["sensor.outdoor_humidity", "Garden", "indigo"],
        ]),
      ],
    },
    {
      path: "office",
      title: "Office",
      icon: "mdi:desk",
      sections: [
        section("Office", "mdi:desk", [
          ["light.study_spotlights", "Spotlights"],
          ["cover.study_shutter", "Shutter"],
          ["switch.in_meeting", "Meeting mode"],
          ["sensor.standing_desk_height", "Desk height"],
        ]),
      ],
    },
    {
      path: "energy",
      title: "Energy",
      icon: "mdi:lightning-bolt",
      sections: [energy],
    },
    {
      path: "security",
      title: "Security",
      icon: "mdi:shield-home",
      sections: [
        section("Security", "mdi:shield-home", [
          ["binary_sensor.kitchen_motion", "Kitchen motion", "blue"],
          ["binary_sensor.outdoor_motion_sensor_motion", "Garden motion"],
          ["light.outdoor_light", "Porch light"],
          ["light.flood_light", "Floodlight"],
        ]),
      ],
    },
  ].map((view) => ({ ...view, type: "sections" }));
};

type Sample = number | "visibility" | "icons";

interface DemoDashboard {
  title: string;
  icon: string;
  count: Sample;
  navigation?: DashboardNavigationConfig;
}

const dashboards: Record<string, DemoDashboard> = {
  "dashboard-touchscreen": {
    title: "Touchscreen",
    icon: "mdi:gesture-tap",
    count: 8,
    navigation: {
      size: "medium",
      expand_on_tap: true,
      show_tab_confirmation: "all",
      confirmation_opacity: 0.85,
    },
  },
  "dashboard-desktop": {
    title: "Desktop",
    icon: "mdi:monitor",
    count: 8,
  },
  "dashboard-large": {
    title: "Large navigation",
    icon: "mdi:magnify-plus-outline",
    count: 8,
    navigation: { size: "large", show_tab_confirmation: "all" },
  },
  "dashboard-icons": {
    title: "Icon navigation",
    icon: "mdi:apps",
    count: "icons",
    navigation: {
      size: "medium",
      expand_on_tap: true,
      show_tab_confirmation: true,
    },
  },
  "dashboard-overflow": {
    title: "Overflow",
    icon: "mdi:arrow-expand-horizontal",
    count: 20,
    navigation: { size: "large", show_tab_confirmation: "all" },
  },
};

export const navigationDemoPanels: Panels = Object.fromEntries(
  Object.entries(dashboards).map(([url_path, { title, icon }]) => [
    url_path,
    {
      url_path,
      title,
      icon,
      component_name: "lovelace",
      config: { mode: "storage" },
    },
  ])
);

// Single-dashboard test routes seed the document once. The packaged samples
// have no query controls or personal settings layer.
function testDashboard(count: Sample): DemoDashboard {
  const { navSize, expand, confirm } = decodeQueryParams(location.search, {
    string: ["navSize", "expand", "confirm"],
  } as const);
  const navigation: DashboardNavigationConfig = {};
  if (
    navSize === "default" ||
    navSize === "small" ||
    navSize === "medium" ||
    navSize === "large"
  ) {
    navigation.size = navSize;
  }
  if (expand === "0" || expand === "1") {
    navigation.expand_on_tap = expand === "1";
  }
  if (confirm === "all") navigation.show_tab_confirmation = "all";
  else if (confirm === "0" || confirm === "1") {
    navigation.show_tab_confirmation = confirm === "1";
  }
  return {
    count,
    title: "Cedar House",
    icon: "mdi:view-dashboard",
    ...(Object.keys(navigation).length ? { navigation } : {}),
  };
}

function sampleConfig({ count, navigation }: DemoDashboard): LovelaceConfig {
  return {
    ...(navigation && { navigation: { ...navigation } }),
    views:
      count === "icons"
        ? iconViews()
        : (count === "visibility"
            ? visibilityViews
            : views.slice(0, count)
          ).map(withSections),
  };
}

// The portable trial replaces Core with a same-origin, loopback-only store.
// Keep the whole dashboard document together, including reordered views.
// A missing file means this sample still has its original configuration.
async function trialDashboard(
  path: string,
  save?: LovelaceConfig
): Promise<LovelaceConfig | undefined> {
  const response = await fetch(`/trial/dashboard/${path}`, {
    credentials: "omit",
    mode: "same-origin",
    redirect: "error",
    cache: "no-store",
    ...(save && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(save),
    }),
  });
  if (!response.ok) throw new Error("Trial dashboard storage unavailable");
  const value: LovelaceConfig = await response.json();
  return Array.isArray(value.views) ? value : undefined;
}

export const navigationScenario =
  (count: Sample | "demo") => async (hass: MockHomeAssistant) => {
    await hass.loadFragmentTranslation("lovelace");
    const samples: Record<string, DemoDashboard> =
      count === "demo" ? dashboards : { lovelace: testDashboard(count) };
    const portable =
      count === "demo" &&
      (location.origin === "http://127.0.0.1:8100" ||
        location.origin === "http://127.0.0.1:8101");
    const entries: LovelaceStorageDashboard[] = Object.entries(samples).map(
      ([url_path, { title, icon }]) => ({
        id: url_path === "lovelace" ? "cedar_house" : url_path,
        url_path,
        title,
        icon,
        mode: "storage",
        show_in_sidebar: true,
        require_admin: false,
      })
    );
    if (count !== "demo") {
      hass.updateHass({
        panels: {
          ...hass.panels,
          lovelace: {
            ...hass.panels.lovelace,
            title: entries[0].title,
            ...(new URLSearchParams(location.search).has("fileDashboard") && {
              config: { mode: "yaml" },
            }),
          },
        },
      });
    }
    hass.mockWS("lovelace/dashboards/list", () => structuredClone(entries));
    hass.mockWS(
      "lovelace/dashboards/update",
      (
        message: Partial<LovelaceDashboardMutableParams> & {
          dashboard_id: string;
          type: string;
        }
      ) => {
        const { dashboard_id, type: _type, ...changes } = message;
        const dashboard = entries.find((item) => item.id === dashboard_id);
        if (!dashboard) throw new Error("Unknown dashboard");
        Object.assign(dashboard, changes);
        return { ...dashboard };
      }
    );

    const documents = new Map<string, LovelaceConfig>();
    const pathOf = (path?: string | null) => {
      const key = path ?? "lovelace";
      if (!Object.prototype.hasOwnProperty.call(samples, key)) {
        throw new Error("Unknown dashboard");
      }
      return key;
    };
    hass.mockWS(
      "lovelace/config",
      async ({ url_path }: { url_path?: string | null }) => {
        const path = pathOf(url_path);
        const config = portable
          ? await trialDashboard(path)
          : documents.get(path);
        return config ? structuredClone(config) : sampleConfig(samples[path]);
      }
    );
    hass.mockWS(
      "lovelace/config/save",
      async ({
        url_path,
        config,
      }: {
        url_path?: string | null;
        config: LovelaceConfig;
      }) => {
        const path = pathOf(url_path);
        if (portable) {
          await trialDashboard(path, config);
        } else {
          documents.set(path, structuredClone(config));
        }
      }
    );
  };
