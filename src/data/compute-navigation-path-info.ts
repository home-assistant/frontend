import {
  mdiDevices,
  mdiHammer,
  mdiLink,
  mdiPalette,
  mdiPuzzle,
  mdiRobot,
  mdiScriptText,
  mdiShape,
  mdiTextureBox,
} from "@mdi/js";
import type {
  Connection,
  HassConfig,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import { isComponentLoaded } from "../common/config/is_component_loaded";
import { computeDeviceName } from "../common/entity/compute_device_name";
import {
  getIngressPanelInfoCollection,
  type IngressPanelInfoMap,
} from "./hassio/ingress";
import { getLovelaceCollection } from "./lovelace";
import type { LovelaceRawConfig } from "./lovelace/config/types";
import { computeViewIcon, computeViewTitle } from "./lovelace/config/view";
import {
  APP_PANEL,
  getPanelIcon,
  getPanelIconPath,
  getPanelTitleFromUrlPath,
} from "./panel";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../common/translations/localize";
import type { AreaRegistryEntry } from "./area/area_registry";
import type { DeviceRegistryEntry } from "./device/device_registry";
import type { Panels } from "../types";

export interface NavigationPathInfoOptions {
  localize: LocalizeFunc;
  panels: Panels;
  areas: Record<string, AreaRegistryEntry>;
  devices: Record<string, DeviceRegistryEntry>;
}

export interface SubscribeNavigationPathInfoOptions extends NavigationPathInfoOptions {
  config: HassConfig;
  connection: Connection;
}

export interface NavigationPathInfo {
  label: string;
  icon?: string;
  iconPath: string;
}

export const DEFAULT_NAVIGATION_PATH_INFO: NavigationPathInfo = {
  label: "",
  iconPath: mdiLink,
};

const AREA_VIEW_PREFIX = "areas-";

export const CONFIG_SUB_ROUTES: Record<
  string,
  { translationKey: LocalizeKeys; iconPath: string }
> = {
  automation: {
    translationKey: "ui.components.navigation-picker.route.automations",
    iconPath: mdiRobot,
  },
  scene: {
    translationKey: "ui.components.navigation-picker.route.scenes",
    iconPath: mdiPalette,
  },
  script: {
    translationKey: "ui.components.navigation-picker.route.scripts",
    iconPath: mdiScriptText,
  },
  tools: {
    translationKey: "ui.components.navigation-picker.route.tools",
    iconPath: mdiHammer,
  },
  integrations: {
    translationKey: "ui.components.navigation-picker.route.integrations",
    iconPath: mdiPuzzle,
  },
  devices: {
    translationKey: "ui.components.navigation-picker.route.devices",
    iconPath: mdiDevices,
  },
  entities: {
    translationKey: "ui.components.navigation-picker.route.entities",
    iconPath: mdiShape,
  },
};

/**
 * Resolve a navigation path to a display label and icon.
 * Works synchronously for panels, areas, and devices.
 * For lovelace views, pass the dashboard config to resolve view title/icon.
 */
export const computeNavigationPathInfo = (
  options: NavigationPathInfoOptions,
  path: string,
  lovelaceConfig?: LovelaceRawConfig,
  ingressPanels?: IngressPanelInfoMap
): NavigationPathInfo => {
  const segments = path.replace(/^\//, "").split(/[/?]/);
  const panelUrlPath = segments[0];
  const subPath = segments[1];

  // /config/areas/area/{areaId}
  if (
    panelUrlPath === "config" &&
    segments[1] === "areas" &&
    segments[2] === "area" &&
    segments[3]
  ) {
    return computeAreaNavigationPathInfo(options.areas, segments[3]);
  }

  // /config/devices/device/{deviceId}
  if (
    panelUrlPath === "config" &&
    segments[1] === "devices" &&
    segments[2] === "device" &&
    segments[3]
  ) {
    return computeDeviceNavigationPathInfo(options.devices, segments[3]);
  }

  // /app/<slug> (ingress addon panel)
  if (panelUrlPath === APP_PANEL && subPath) {
    return computeIngressNavigationPathInfo(subPath, ingressPanels);
  }

  // /config/{subRoute} (e.g. /config/automation, /config/integrations)
  if (panelUrlPath === "config" && subPath && subPath in CONFIG_SUB_ROUTES) {
    const route = CONFIG_SUB_ROUTES[subPath];
    return {
      label: options.localize(route.translationKey) || subPath,
      iconPath: route.iconPath,
    };
  }

  const panel = panelUrlPath ? options.panels[panelUrlPath] : undefined;
  const panelIcon = panel ? getPanelIcon(panel) : undefined;
  const panelIconPath = panel ? getPanelIconPath(panel) : undefined;

  // /home/areas-{areaId} (area dashboard view)
  if (subPath?.startsWith(AREA_VIEW_PREFIX)) {
    const areaId = subPath.slice(AREA_VIEW_PREFIX.length);
    return computeAreaNavigationPathInfo(options.areas, areaId);
  }

  const isDashboard = panel?.component_name === "lovelace";

  const panelInfo: NavigationPathInfo = {
    label:
      getPanelTitleFromUrlPath(
        options.localize,
        options.panels,
        panelUrlPath
      ) || panelUrlPath,
    icon: panelIcon || (isDashboard ? "mdi:view-dashboard" : undefined),
    iconPath: panelIconPath || mdiLink,
  };

  // Lovelace view path
  if (subPath && lovelaceConfig && "views" in lovelaceConfig) {
    const viewIndex = lovelaceConfig.views.findIndex(
      (v, index) => (v.path ?? String(index)) === subPath
    );
    if (viewIndex !== -1) {
      const view = lovelaceConfig.views[viewIndex];
      return {
        ...panelInfo,
        label: computeViewTitle(view, viewIndex),
        icon: computeViewIcon(view),
      };
    }
  }

  return panelInfo;
};

const computeAreaNavigationPathInfo = (
  areas: Record<string, AreaRegistryEntry>,
  areaId: string
): NavigationPathInfo => {
  const area = areas[areaId];
  return {
    label: area?.name || areaId,
    icon: area?.icon || undefined,
    iconPath: mdiTextureBox,
  };
};

const computeDeviceNavigationPathInfo = (
  devices: Record<string, DeviceRegistryEntry>,
  deviceId: string
): NavigationPathInfo => {
  const device = devices[deviceId];
  return {
    label: (device ? computeDeviceName(device) : undefined) || deviceId,
    iconPath: mdiDevices,
  };
};

const computeIngressNavigationPathInfo = (
  slug: string,
  ingressPanels?: IngressPanelInfoMap
): NavigationPathInfo => {
  const panel = ingressPanels?.[slug];
  return {
    label: panel?.title || slug,
    icon: panel?.icon || undefined,
    iconPath: mdiPuzzle,
  };
};

/**
 * Subscribe to navigation path info updates.
 * Resolves synchronously first, then subscribes to lovelace config
 * updates for view paths and ingress panel info for app paths.
 */
export const subscribeNavigationPathInfo = (
  options: SubscribeNavigationPathInfoOptions,
  path: string,
  onChange: (info: NavigationPathInfo) => void
): UnsubscribeFunc | undefined => {
  const segments = path.replace(/^\//, "").split(/[/?]/);
  const panelUrlPath = segments[0];

  // Subscribe to ingress panels for /app/<slug> paths
  if (
    panelUrlPath === APP_PANEL &&
    segments[1] &&
    isComponentLoaded(options.config, "hassio")
  ) {
    try {
      const collection = getIngressPanelInfoCollection(options.connection);
      // Use cached state for immediate resolution if available
      const info = computeNavigationPathInfo(
        options,
        path,
        undefined,
        collection.state
      );
      onChange(info);
      let current = info;
      return collection.subscribe((panels) => {
        const newInfo = computeNavigationPathInfo(
          options,
          path,
          undefined,
          panels
        );
        if (newInfo.label !== current.label || newInfo.icon !== current.icon) {
          current = newInfo;
          onChange(newInfo);
        }
      });
    } catch (_err) {
      // Supervisor may not be available
    }
  }

  const info = computeNavigationPathInfo(options, path);
  onChange(info);

  const panel = panelUrlPath ? options.panels[panelUrlPath] : undefined;
  if (segments[1] && panel?.component_name === "lovelace") {
    let current = info;
    const collection = getLovelaceCollection(options.connection, panelUrlPath);
    return collection.subscribe((config) => {
      const newInfo = computeNavigationPathInfo(options, path, config);
      if (newInfo.label !== current.label || newInfo.icon !== current.icon) {
        current = newInfo;
        onChange(newInfo);
      }
    });
  }

  return undefined;
};
