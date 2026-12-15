import {
  mdiAccessPointNetwork,
  mdiApps,
  mdiBackupRestore,
  mdiBadgeAccountHorizontal,
  mdiCellphoneCog,
  mdiDatabase,
  mdiFlask,
  mdiHomeCity,
  mdiInformationOutline,
  mdiLabel,
  mdiLinkVariant,
  mdiMapMarkerRadius,
  mdiMemory,
  mdiNetwork,
  mdiPuzzle,
  mdiRenameOutline,
  mdiScrewdriver,
  mdiShape,
  mdiSofa,
  mdiStarFourPoints,
  mdiUpdate,
  mdiViewDashboard,
} from "@mdi/js";
import type { PageNavigation } from "../../layouts/hass-tabs-subpage";
import { configSections } from "./config-sections";

/** The Settings menu opens the external app's own settings with this path. */
export const EXTERNAL_APP_SETTINGS_PATH = "#external-app-configuration";

export interface SettingsMenuItem extends PageNavigation {
  /** Other paths whose pages open from this item, so it is active on them. */
  childPaths?: string[];
}

/**
 * The Settings menu: the rarely-needed technical setup, grouped. Pages people
 * use to run their home, like devices and automations, live in the Library.
 */
export const SETTINGS_MENU: SettingsMenuItem[][] = [
  [
    {
      path: "/config/cloud",
      name: "Home Assistant Link",
      iconPath: mdiLinkVariant,
      iconColor: "#3B808E",
      component: "cloud",
    },
    {
      path: "/config/integrations",
      translationKey: "ui.panel.config.integrations.caption",
      iconPath: mdiPuzzle,
      iconColor: "#2D338F",
      core: true,
      childPaths: ["/config/application_credentials"],
    },
    {
      path: "/config/connectivity",
      translationKey: "ui.panel.config.dashboard.connectivity.main",
      iconPath: mdiAccessPointNetwork,
      iconColor: "#00838F",
      core: true,
      childPaths: configSections.connectivity.map((page) => page.path),
    },
    {
      path: "/config/apps",
      translationKey: "ui.panel.config.dashboard.apps.main",
      iconPath: mdiApps,
      iconColor: "#F1C447",
      core: true,
    },
    {
      path: "/config/lovelace/dashboards",
      translationKey: "ui.panel.config.dashboard.dashboards.main",
      iconPath: mdiViewDashboard,
      iconColor: "#B1345C",
      component: "lovelace",
      childPaths: ["/config/lovelace"],
    },
    {
      path: "/config/ai",
      translationKey: "ui.panel.config.ai.caption",
      iconPath: mdiStarFourPoints,
      iconColor: "#8B69E3",
      core: true,
    },
    {
      path: EXTERNAL_APP_SETTINGS_PATH,
      translationKey: "ui.panel.config.dashboard.companion.main",
      iconPath: mdiCellphoneCog,
      iconColor: "#8E24AA",
    },
  ],
  [
    {
      path: "/config/general",
      translationKey: "ui.panel.config.core.caption",
      iconPath: mdiHomeCity,
      iconColor: "#653249",
      core: true,
    },
    {
      path: "/config/users",
      translationKey: "ui.panel.config.users.caption",
      iconPath: mdiBadgeAccountHorizontal,
      iconColor: "#5A87FA",
      core: true,
    },
    {
      path: "/config/areas",
      translationKey: "ui.panel.config.areas.caption",
      iconPath: mdiSofa,
      iconColor: "#E48629",
      core: true,
    },
    {
      path: "/config/labels",
      translationKey: "ui.panel.config.labels.caption",
      iconPath: mdiLabel,
      iconColor: "#2D338F",
      core: true,
    },
    {
      path: "/config/zone",
      translationKey: "ui.panel.config.zone.caption",
      iconPath: mdiMapMarkerRadius,
      iconColor: "#E48629",
      component: "zone",
    },
  ],
  [
    {
      path: "/config/updates",
      translationKey: "ui.panel.config.updates.caption",
      iconPath: mdiUpdate,
      iconColor: "#3B808E",
      core: true,
    },
    {
      path: "/config/repairs",
      translationKey: "ui.panel.config.repairs.caption",
      iconPath: mdiScrewdriver,
      iconColor: "#5c995c",
      core: true,
    },
  ],
  [
    {
      path: "/config/storage",
      translationKey: "ui.panel.config.storage.caption",
      iconPath: mdiDatabase,
      iconColor: "#518C43",
      component: ["hassio", "recorder"],
    },
    {
      path: "/config/backup",
      translationKey: "ui.panel.config.backup.caption",
      iconPath: mdiBackupRestore,
      iconColor: "#0D47A1",
      component: "backup",
    },
    {
      path: "/config/network",
      translationKey: "ui.panel.config.network.caption",
      iconPath: mdiNetwork,
      iconColor: "#B1345C",
      core: true,
      childPaths: configSections.network_discovery.map((page) => page.path),
    },
    {
      path: "/config/hardware",
      translationKey: "ui.panel.config.hardware.caption",
      iconPath: mdiMemory,
      iconColor: "#301A8E",
      component: ["hassio", "hardware"],
    },
  ],
  [
    {
      path: "/config/analytics",
      translationKey: "ui.panel.config.analytics.caption",
      iconPath: mdiShape,
      iconColor: "#f1c447",
      core: true,
    },
    {
      path: "/config/labs",
      translationKey: "ui.panel.config.labs.caption",
      iconPath: mdiFlask,
      iconColor: "#b1b134",
      core: true,
    },
    {
      path: "/config/entity-id-format",
      translationKey: "ui.panel.config.entity_id_format.caption",
      iconPath: mdiRenameOutline,
      iconColor: "#24a5cb",
      core: true,
    },
  ],
  [
    {
      path: "/config/info",
      translationKey: "ui.panel.config.info.caption",
      iconPath: mdiInformationOutline,
      iconColor: "#4A5963",
      core: true,
    },
  ],
];

/** Pages under /config that left Settings for the Library. They open on
 * their own, without the Settings menu. */
const PAGES_OUTSIDE_SETTINGS = [
  "/config/devices",
  "/config/entities",
  "/config/helpers",
  "/config/automation",
  "/config/scene",
  "/config/script",
  "/config/blueprint",
  "/config/person",
  "/config/tags",
  "/config/voice-assistants",
  "/config/logs",
  "/config/tools",
  "/config/energy",
];

const isUnder = (path: string, base: string) =>
  path === base || path.startsWith(`${base}/`);

/** Whether the page at this path is part of Settings and shows its menu. */
export const isSettingsPath = (path: string): boolean =>
  isUnder(path, "/config") &&
  !PAGES_OUTSIDE_SETTINGS.some((base) => isUnder(path, base));

/** The menu item the page at this path opens from, if any. */
export const findSettingsMenuItem = (
  path: string
): SettingsMenuItem | undefined => {
  let best: SettingsMenuItem | undefined;
  let bestLength = -1;
  for (const item of SETTINGS_MENU.flat()) {
    for (const base of [item.path, ...(item.childPaths ?? [])]) {
      if (isUnder(path, base) && base.length > bestLength) {
        best = item;
        bestLength = base.length;
      }
    }
  }
  return best;
};
