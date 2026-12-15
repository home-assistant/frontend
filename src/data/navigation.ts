import {
  mdiAccount,
  mdiCog,
  mdiDevices,
  mdiHammer,
  mdiMicrophone,
  mdiNfcVariant,
  mdiPalette,
  mdiPaletteSwatch,
  mdiRobot,
  mdiScriptText,
  mdiShape,
  mdiTextBoxOutline,
  mdiTools,
} from "@mdi/js";
import memoizeOne from "memoize-one";
import type { HassConfig } from "home-assistant-js-websocket";
import { isComponentLoaded } from "../common/config/is_component_loaded";
import { stringCompare } from "../common/string/compare";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../common/translations/localize";
import type { FrontendLocaleData } from "./translation";
import type { SidebarFrontendUserData } from "./frontend";
import {
  computePanels,
  FIXED_PANELS,
  getPanelIcon,
  getPanelIconPath,
  getPanelTitle,
  SYSTEM_PANELS,
} from "./panel";
import type { Panels, PanelInfo } from "../types";

/** The Library groups, in the order the Library shows them. */
export const NAVIGATION_GROUPS = [
  "dashboards",
  "home",
  "automate",
  "plans",
  "records",
  "extend",
  "system",
] as const;

export type NavigationGroup = (typeof NAVIGATION_GROUPS)[number];

/** A place in the app people can open from the Library or pin. */
export interface NavigationDestination {
  /** Stable id used for pins: a panel's url path, or a page id. */
  id: string;
  /** Where the destination opens. */
  path: string;
  /** The panel the destination lives in. */
  panel: string;
  title: string;
  icon?: string;
  iconPath?: string;
  group: NavigationGroup;
}

interface NavigationPage {
  id: string;
  path: string;
  titleKey: LocalizeKeys;
  iconPath: string;
  group: NavigationGroup;
  /** Shown only when one of these integrations is loaded. */
  component?: string;
}

const CONFIG_PANEL = "config";

/** Pages inside Settings that the Library and pins reach directly. They only
 * exist for people who can open Settings. */
const NAVIGATION_PAGES: NavigationPage[] = [
  {
    id: "devices",
    path: "/config/devices/dashboard",
    titleKey: "ui.navigation.pages.devices",
    iconPath: mdiDevices,
    group: "home",
  },
  {
    id: "entities",
    path: "/config/entities",
    titleKey: "ui.navigation.pages.entities",
    iconPath: mdiShape,
    group: "home",
  },
  {
    id: "helpers",
    path: "/config/helpers",
    titleKey: "ui.navigation.pages.helpers",
    iconPath: mdiTools,
    group: "home",
  },
  {
    id: "people",
    path: "/config/person",
    titleKey: "ui.navigation.pages.people",
    iconPath: mdiAccount,
    group: "home",
    component: "person",
  },
  {
    id: "voice-assistants",
    path: "/config/voice-assistants",
    titleKey: "ui.navigation.pages.voice_assistants",
    iconPath: mdiMicrophone,
    group: "home",
  },
  {
    id: "tags",
    path: "/config/tags",
    titleKey: "ui.navigation.pages.tags",
    iconPath: mdiNfcVariant,
    group: "home",
    component: "tag",
  },
  {
    id: "automations",
    path: "/config/automation/dashboard",
    titleKey: "ui.navigation.pages.automations",
    iconPath: mdiRobot,
    group: "automate",
  },
  {
    id: "scenes",
    path: "/config/scene/dashboard",
    titleKey: "ui.navigation.pages.scenes",
    iconPath: mdiPalette,
    group: "automate",
    component: "scene",
  },
  {
    id: "scripts",
    path: "/config/script/dashboard",
    titleKey: "ui.navigation.pages.scripts",
    iconPath: mdiScriptText,
    group: "automate",
    component: "script",
  },
  {
    id: "blueprints",
    path: "/config/blueprint/dashboard",
    titleKey: "ui.navigation.pages.blueprints",
    iconPath: mdiPaletteSwatch,
    group: "automate",
    component: "blueprint",
  },
  {
    id: "logs",
    path: "/config/logs",
    titleKey: "ui.navigation.pages.logs",
    iconPath: mdiTextBoxOutline,
    group: "records",
  },
  {
    id: "tools",
    path: "/config/tools",
    titleKey: "ui.navigation.pages.tools",
    iconPath: mdiHammer,
    group: "system",
  },
];

/** Which Library group a panel lands in, by its component. Panels from apps
 * and integrations that are not listed here land in Extend. */
const PANEL_GROUPS: Record<string, NavigationGroup> = {
  home: "dashboards",
  lovelace: "dashboards",
  energy: "dashboards",
  light: "dashboards",
  security: "dashboards",
  climate: "dashboards",
  map: "dashboards",
  maintenance: "dashboards",
  "media-browser": "home",
  calendar: "plans",
  todo: "plans",
  history: "records",
  logbook: "records",
  config: "system",
};

/** Built-in dashboards keep a fixed order after the Lovelace dashboards. */
const BUILT_IN_ORDER = [
  "light",
  "security",
  "climate",
  "energy",
  "map",
  "maintenance",
];

/** Pins for people who never arranged their navigation. The landing page
 * always comes first and is not part of this list. */
export const DEFAULT_PINS = [
  "devices",
  "automations",
  "energy",
  "tools",
  CONFIG_PANEL,
];

const isNavigablePanel = (panel: PanelInfo) =>
  Boolean(panel.title) &&
  panel.show_in_sidebar !== false &&
  !SYSTEM_PANELS.includes(panel.url_path) &&
  (!FIXED_PANELS.includes(panel.url_path) || panel.url_path === CONFIG_PANEL);

const comparePanels = (
  a: PanelInfo,
  b: PanelInfo,
  landing: string,
  language: string,
  titleA: string,
  titleB: string
) => {
  if (a.url_path === landing) {
    return -1;
  }
  if (b.url_path === landing) {
    return 1;
  }
  const aLovelace = a.component_name === "lovelace";
  const bLovelace = b.component_name === "lovelace";
  if (aLovelace !== bLovelace) {
    return aLovelace ? -1 : 1;
  }
  const aIndex = BUILT_IN_ORDER.indexOf(a.component_name);
  const bIndex = BUILT_IN_ORDER.indexOf(b.component_name);
  if (aIndex !== bIndex) {
    if (aIndex === -1) {
      return 1;
    }
    if (bIndex === -1) {
      return -1;
    }
    return aIndex - bIndex;
  }
  return stringCompare(titleA, titleB, language);
};

/**
 * Every destination the current user can open, ordered by Library group.
 * Panels come from the backend, which only sends the panels the user may
 * see. Settings pages only exist when the user can open Settings.
 */
export const computeNavigationDestinations = memoizeOne(
  (
    panels: Panels,
    landing: string,
    config: HassConfig,
    localize: LocalizeFunc,
    locale: FrontendLocaleData
  ): NavigationDestination[] => {
    const panelDestinations = Object.values(panels)
      .filter(isNavigablePanel)
      .map((panel) => ({
        panel,
        title: getPanelTitle({ localize }, panel) || panel.url_path,
      }))
      .sort((a, b) =>
        comparePanels(
          a.panel,
          b.panel,
          landing,
          locale.language,
          a.title,
          b.title
        )
      )
      .map(({ panel, title }): NavigationDestination => ({
        id: panel.url_path,
        path: `/${panel.url_path}`,
        panel: panel.url_path,
        title,
        icon: getPanelIcon(panel),
        iconPath:
          panel.url_path === CONFIG_PANEL ? mdiCog : getPanelIconPath(panel),
        group: PANEL_GROUPS[panel.component_name] ?? "extend",
      }));

    const pageDestinations: NavigationDestination[] =
      CONFIG_PANEL in panels
        ? NAVIGATION_PAGES.filter(
            (page) =>
              !page.component || isComponentLoaded(config, page.component)
          ).map((page) => ({
            id: page.id,
            path: page.path,
            panel: CONFIG_PANEL,
            title: localize(page.titleKey),
            iconPath: page.iconPath,
            group: page.group,
          }))
        : [];

    // Settings closes the System group, after the pages that live in it.
    const all = [...panelDestinations, ...pageDestinations];
    return NAVIGATION_GROUPS.flatMap((group) => {
      const inGroup = all.filter((destination) => destination.group === group);
      return group === "system"
        ? [
            ...inGroup.filter((d) => d.id !== CONFIG_PANEL),
            ...inGroup.filter((d) => d.id === CONFIG_PANEL),
          ]
        : inGroup;
    });
  }
);

/**
 * The ids to pin after the landing page. Uses the stored pins once the user
 * arranged them. Before that, someone who arranged the old sidebar keeps it:
 * its visible panels become their pins, with Settings at the end as before.
 * Everyone else gets the default pins.
 */
export const computePinIds = (
  panels: Panels,
  landing: string,
  sidebar: SidebarFrontendUserData | null | undefined,
  locale: FrontendLocaleData
): string[] => {
  if (sidebar?.pins) {
    return sidebar.pins;
  }

  if (sidebar?.panelOrder?.length || sidebar?.hiddenPanels?.length) {
    const [visible] = computePanels(
      panels,
      landing,
      sidebar.panelOrder ?? [],
      sidebar.hiddenPanels ?? [],
      locale
    );
    return [
      ...visible
        .map((panel) => panel.url_path)
        .filter((urlPath) => urlPath !== landing),
      CONFIG_PANEL,
    ];
  }

  return DEFAULT_PINS;
};

/**
 * Resolve pins to destinations: the landing page first, then each pinned
 * destination the user can open, once.
 */
export const resolvePins = (
  destinations: NavigationDestination[],
  landing: string,
  pinIds: string[]
): NavigationDestination[] => {
  const byId = new Map(destinations.map((d) => [d.id, d]));
  const pins: NavigationDestination[] = [];
  const seen = new Set<string>();
  for (const id of [landing, ...pinIds]) {
    const destination = byId.get(id);
    if (destination && !seen.has(id)) {
      seen.add(id);
      pins.push(destination);
    }
  }
  return pins;
};

/**
 * The destination the current path belongs to, out of the given ones. A page
 * wins over the panel it lives in, so on /config/devices the Devices pin is
 * active rather than Settings.
 */
export const findActiveDestination = (
  destinations: NavigationDestination[],
  path: string
): NavigationDestination | undefined => {
  let best: NavigationDestination | undefined;
  let bestLength = -1;
  for (const destination of destinations) {
    const base =
      destination.path === `/${destination.panel}`
        ? destination.path
        : destination.path.replace(/\/dashboard$/, "");
    const matches = path === base || path.startsWith(`${base}/`);
    if (matches && base.length > bestLength) {
      best = destination;
      bestLength = base.length;
    }
  }
  return best;
};
