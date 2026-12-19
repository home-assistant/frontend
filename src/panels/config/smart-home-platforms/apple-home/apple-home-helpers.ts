import type { HassEntityStates } from "home-assistant-js-websocket";
import {
  mdiAccount,
  mdiAirHumidifier,
  mdiButtonPointer,
  mdiCast,
  mdiCctv,
  mdiCrosshairsGps,
  mdiDevices,
  mdiFan,
  mdiFormatListBulleted,
  mdiGauge,
  mdiGestureTapButton,
  mdiLightbulb,
  mdiLock,
  mdiPalette,
  mdiRadioboxMarked,
  mdiRemote,
  mdiRobot,
  mdiRobotMower,
  mdiRobotVacuum,
  mdiScriptText,
  mdiShieldHome,
  mdiTelevision,
  mdiThermostat,
  mdiToggleSwitch,
  mdiToggleSwitchOutline,
  mdiValve,
  mdiWaterBoiler,
  mdiWindowShutter,
} from "@mdi/js";
import { deleteConfigEntry } from "../../../../data/config_entries";
import { formatListWithAnds } from "../../../../common/string/format-list";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { goBack, navigate } from "../../../../common/navigate";
import { entitiesFilterQueryString } from "../../../../common/url/entities-query-params";
import { afterNextRender } from "../../../../common/util/render-status";
import type {
  HomeKitAccessory,
  HomeKitBridge,
  HomeKitCatalog,
  HomeKitEntityInfo,
  HomeKitOverview,
  HomeKitRules,
  HomeKitUnmatched,
} from "../../../../data/homekit";
import type { LabelRegistryEntry } from "../../../../data/label/label_registry";
import {
  effectiveHomeKitDomains,
  isDefaultHomeKitDomains,
  isHomeKitPreviewOutdated,
  previewHomeKitRules,
  unpairHomeKitEntry,
  updateHomeKitRules,
} from "../../../../data/homekit";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import type {
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../../../types";
import { showAppleHomeAffectedDialog } from "./dialogs/show-dialog-apple-home-affected";

export const APPLE_HOME_PATH = "/config/apple-home";

/** The entities table, showing what Apple Home shares */
export const APPLE_HOME_ENTITIES_PATH = `/config/entities?${entitiesFilterQueryString(
  { "ha-filter-voice-assistants": ["homekit"] }
)}`;

/** The cards of the Types page, and the domains each lists */
export const DOMAIN_GROUPS = {
  devices: [
    "light",
    "switch",
    "input_boolean",
    "remote",
    "cover",
    "climate",
    "fan",
    "humidifier",
    "water_heater",
    "media_player",
    "vacuum",
    "lawn_mower",
    "valve",
  ],
  sensors: ["binary_sensor", "sensor", "person", "device_tracker"],
  security: ["alarm_control_panel"],
  automations: [
    "scene",
    "script",
    "automation",
    "button",
    "input_button",
    "select",
    "input_select",
  ],
} as const satisfies Record<string, readonly string[]>;

export const DOMAIN_ICONS: Record<string, string> = {
  light: mdiLightbulb,
  switch: mdiToggleSwitch,
  input_boolean: mdiToggleSwitchOutline,
  remote: mdiRemote,
  cover: mdiWindowShutter,
  climate: mdiThermostat,
  fan: mdiFan,
  humidifier: mdiAirHumidifier,
  water_heater: mdiWaterBoiler,
  media_player: mdiCast,
  vacuum: mdiRobotVacuum,
  lawn_mower: mdiRobotMower,
  valve: mdiValve,
  binary_sensor: mdiRadioboxMarked,
  sensor: mdiGauge,
  person: mdiAccount,
  device_tracker: mdiCrosshairsGps,
  alarm_control_panel: mdiShieldHome,
  scene: mdiPalette,
  script: mdiScriptText,
  automation: mdiRobot,
  button: mdiGestureTapButton,
  input_button: mdiButtonPointer,
  select: mdiFormatListBulleted,
  input_select: mdiFormatListBulleted,
};

export const accessoryIcon = (entityId: string | null) => {
  if (!entityId) {
    return mdiDevices;
  }
  switch (computeDomain(entityId)) {
    case "camera":
      return mdiCctv;
    case "lock":
      return mdiLock;
    case "remote":
      return mdiRemote;
    default:
      return mdiTelevision;
  }
};

export type EntityNameFunc = (entityId: string) => string;

export const entityName = (
  states: HassEntityStates,
  formatEntityName: HomeAssistantFormatters["formatEntityName"],
  entityId: string
): string => {
  const stateObj = states[entityId];
  return stateObj ? formatEntityName(stateObj) : entityId;
};

/** One from YAML whose filter names no entity goes by its entry title */
export const accessoryName = (
  nameOf: EntityNameFunc,
  accessory: HomeKitAccessory
): string =>
  accessory.entity_id ? nameOf(accessory.entity_id) : accessory.title;

/**
 * The first entities by name, for example "Garage light, Porch light and 3
 * more". Patterns are listed as they are.
 */
const names = (
  i18n: HomeAssistantInternationalization,
  nameOf: EntityNameFunc,
  entityIds: string[],
  patterns: string[] = []
) => {
  const all = [...entityIds.map(nameOf), ...patterns];
  const shown = all.slice(0, 2);
  const rest = all.length - shown.length;
  return formatListWithAnds(
    i18n.locale,
    rest
      ? [
          ...shown,
          i18n.localize("ui.panel.config.apple_home.more", { count: rest }),
        ]
      : shown
  );
};

/** The bridge whose rules a page edits, or none for Apple Home as a whole. */
export const rulesTarget = (
  overview: HomeKitOverview,
  bridgeId: string | null
): { bridge?: HomeKitBridge; rules: HomeKitRules } => {
  if (overview.management === "manual") {
    const bridge =
      overview.bridges.find((b) => b.entry_id === bridgeId) ??
      overview.bridges.find((b) => b.main);
    if (bridge?.rules) {
      return { bridge, rules: bridge.rules };
    }
  }
  return { rules: overview.rules };
};

/**
 * For example "Paired", "Not paired" or "Paused". The pairing is only known
 * while it runs, so a stopped one is not called "Not paired".
 */
export const pairingStatus = (
  localize: LocalizeFunc,
  entry: HomeKitBridge | HomeKitAccessory,
  short = false
) => {
  if (entry.disabled || entry.status === "paused") {
    return localize("ui.panel.config.apple_home.pairing.paused");
  }
  if (entry.status === "starting") {
    return localize("ui.panel.config.apple_home.pairing.starting");
  }
  if (entry.status !== "running") {
    return localize("ui.panel.config.apple_home.pairing.not_running");
  }
  return localize(
    entry.paired
      ? short
        ? "ui.panel.config.apple_home.pairing.paired_short"
        : "ui.panel.config.apple_home.pairing.paired"
      : short
        ? "ui.panel.config.apple_home.pairing.not_paired_short"
        : "ui.panel.config.apple_home.pairing.not_paired"
  );
};

/** Entities shown as another type, of one bridge or all of them */
export const showAsChangedIds = (
  entities: Record<string, HomeKitEntityInfo> | undefined,
  bridgeId?: string | null
): string[] =>
  Object.entries(entities ?? {})
    .filter(
      ([entityId, info]) =>
        info.show_as &&
        // A switch, fan or valve kept as its own type is not shown differently
        info.show_as !== computeDomain(entityId) &&
        // Bridges from before Apple Home can share it more than once
        (!bridgeId || info.entry_ids.includes(bridgeId))
    )
    .map(([entityId]) => entityId);

/** For example "Default types · 11 of 14", "All types" or "Custom · 5 of 14". */
export const describeTypes = (
  localize: LocalizeFunc,
  rules: HomeKitRules,
  catalog?: HomeKitCatalog
) => {
  if (!catalog) {
    return localize("ui.panel.config.apple_home.share.types_default_short");
  }
  const total = catalog.domains.length;
  const on = effectiveHomeKitDomains(rules, catalog);
  if (isDefaultHomeKitDomains(rules.domains, catalog)) {
    return localize("ui.panel.config.apple_home.share.types_default", {
      count: on.length,
      total,
    });
  }
  if (on.length === total) {
    return localize("ui.panel.config.apple_home.share.types_all");
  }
  if (!on.length) {
    return localize("ui.panel.config.apple_home.share.types_none");
  }
  return localize("ui.panel.config.apple_home.share.types_custom", {
    count: on.length,
    total,
  });
};

export const describeWhere = (
  i18n: HomeAssistantInternationalization,
  registries: Pick<HomeAssistantRegistries, "areas" | "floors">,
  rules: HomeKitRules,
  labels: LabelRegistryEntry[] = []
): string => {
  if (rules.where === null) {
    return i18n.localize("ui.panel.config.apple_home.share.where_all");
  }
  const places = [
    ...rules.where.floors.map((id) => registries.floors[id]?.name ?? id),
    ...rules.where.areas.map((id) => registries.areas[id]?.name ?? id),
    ...rules.where.labels.map(
      (id) => labels.find((label) => label.label_id === id)?.name ?? id
    ),
  ];
  return places.length
    ? formatListWithAnds(i18n.locale, places)
    : i18n.localize("ui.panel.config.apple_home.share.where_none");
};

/** For example "1 never shared: Garage light". */
export const describeExceptions = (
  i18n: HomeAssistantInternationalization,
  nameOf: EntityNameFunc,
  rules: HomeKitRules
) => {
  const localize = i18n.localize;
  const always = rules.always.length + rules.always_globs.length;
  const never = rules.never.length + rules.never_globs.length;
  const parts: string[] = [];
  if (always) {
    parts.push(
      localize("ui.panel.config.apple_home.share.exceptions_always", {
        count: always,
        names: names(i18n, nameOf, rules.always, rules.always_globs),
      })
    );
  }
  if (never) {
    parts.push(
      localize("ui.panel.config.apple_home.share.exceptions_never", {
        count: never,
        names: names(i18n, nameOf, rules.never, rules.never_globs),
      })
    );
  }
  return parts.length
    ? parts.join(" · ")
    : localize("ui.panel.config.apple_home.share.exceptions_none");
};

/** For example "2 changed: Garden sprinkler, Coffee machine". */
export const describeShowAs = (
  i18n: HomeAssistantInternationalization,
  nameOf: EntityNameFunc,
  changed: string[]
) => {
  if (!changed.length) {
    return i18n.localize("ui.panel.config.apple_home.share.show_as_none");
  }
  return i18n.localize("ui.panel.config.apple_home.share.show_as_changed", {
    count: changed.length,
    names: names(i18n, nameOf, changed),
  });
};

/**
 * What a bridge shares, in one line, for example "Living Room" or
 * "All covers, except Garage door".
 */
export const describeBridge = (
  i18n: HomeAssistantInternationalization,
  nameOf: EntityNameFunc,
  registries: Pick<HomeAssistantRegistries, "areas" | "floors">,
  overview: HomeKitOverview,
  bridge: HomeKitBridge,
  catalog?: HomeKitCatalog,
  labels?: LabelRegistryEntry[]
): string | undefined => {
  const localize = i18n.localize;
  if (overview.management === "auto") {
    return bridge.entity_count >= bridge.capacity
      ? localize("ui.panel.config.apple_home.bridges.full")
      : undefined;
  }
  if (overview.bridges.length === 1 || !bridge.rules) {
    return undefined;
  }
  const rules = bridge.rules;
  const parts: string[] = [];
  const on = catalog ? effectiveHomeKitDomains(rules, catalog) : [];
  const isDefault =
    rules.domains === null ||
    (catalog !== undefined && isDefaultHomeKitDomains(rules.domains, catalog));
  if (bridge.main && isDefault && rules.where === null) {
    parts.push(localize("ui.panel.config.apple_home.bridges.everything_else"));
  } else {
    if (!isDefault && catalog && on.length && on.length <= 2) {
      parts.push(
        localize("ui.panel.config.apple_home.bridges.all_of", {
          types: formatListWithAnds(
            i18n.locale,
            on.map((type) =>
              localize(`ui.panel.config.apple_home.types.${type}.name` as any)
            )
          ).toLowerCase(),
        })
      );
    } else if (
      !isDefault &&
      catalog &&
      on.length === 0 &&
      rules.always.length + rules.always_globs.length
    ) {
      parts.push(names(i18n, nameOf, rules.always, rules.always_globs));
    } else if (!isDefault && catalog) {
      parts.push(describeTypes(localize, rules, catalog));
    }
    if (rules.where !== null) {
      parts.push(describeWhere(i18n, registries, rules, labels));
    }
  }
  // Default types in the whole home, on a bridge that is not the main one
  const description =
    parts.join(" · ") ||
    (catalog ? describeTypes(localize, rules, catalog) : "");
  if (description && rules.never.length + rules.never_globs.length) {
    return localize("ui.panel.config.apple_home.bridges.except", {
      shares: description,
      names: names(i18n, nameOf, rules.never, rules.never_globs),
    });
  }
  return description || undefined;
};

/**
 * Save rules, asking first when the change affects paired entities.
 *
 * Returns false when the user cancelled.
 */
export const saveRulesWithPreview = async (
  element: HTMLElement,
  api: HomeAssistantApi,
  nameOf: EntityNameFunc,
  rules: HomeKitRules,
  bridgeId?: string,
  attempts = 3
): Promise<boolean> => {
  const preview = await previewHomeKitRules(api, rules, bridgeId);
  let unmatched: HomeKitUnmatched = "keep";
  if (preview.no_longer_matching.length) {
    const choice = await showAppleHomeAffectedDialog(element, {
      entities: preview.no_longer_matching.map(nameOf),
    });
    if (!choice) {
      return false;
    }
    unmatched = choice;
  }
  try {
    await updateHomeKitRules(api, rules, unmatched, bridgeId, preview.token);
  } catch (err: unknown) {
    // Something changed since the preview, so ask again with the new one
    if (isHomeKitPreviewOutdated(err) && attempts > 1) {
      return saveRulesWithPreview(
        element,
        api,
        nameOf,
        rules,
        bridgeId,
        attempts - 1
      );
    }
    throw err;
  }
  return true;
};

// Codes Apple Home's commands, and the flows they start, answer with
const ERROR_CODES = new Set([
  "already_set_up",
  "bridge_full",
  "name_in_use",
  "not_created",
  "not_found",
  "not_set_up",
  "not_supported",
  "option_conflict",
  "paused",
  "port_in_use",
  "preview_outdated",
]);

/**
 * What went wrong, translated where Apple Home answered with a code. Takes
 * websocket errors and the rejections of REST calls, which carry the
 * answer in their body.
 */
export const appleHomeErrorMessage = (
  localize: LocalizeFunc,
  err: any
): string => {
  const code = err?.code;
  if (typeof code === "string" && ERROR_CODES.has(code)) {
    return localize(`ui.panel.config.apple_home.errors.${code}` as any);
  }
  return (
    err?.message ||
    err?.body?.message ||
    err?.error ||
    localize("ui.panel.config.apple_home.errors.unknown")
  );
};

/** Runs an action, telling what went wrong; returns whether it worked. */
export const runAppleHomeAction = async (
  element: HTMLElement,
  localize: LocalizeFunc,
  action: () => Promise<unknown>
): Promise<boolean> => {
  try {
    await action();
    return true;
  } catch (err: unknown) {
    await showAlertDialog(element, {
      title: localize("ui.panel.config.apple_home.errors.title"),
      text: appleHomeErrorMessage(localize, err),
      warning: true,
    });
    return false;
  }
};

export const confirmUnpair = async (
  element: HTMLElement,
  localize: LocalizeFunc,
  api: HomeAssistantApi,
  entryId: string
) => {
  const confirmed = await showConfirmationDialog(element, {
    title: localize("ui.panel.config.apple_home.settings.unpair"),
    text: localize("ui.panel.config.apple_home.settings.unpair_confirm"),
    confirmText: localize("ui.panel.config.apple_home.settings.unpair"),
    destructive: true,
  });
  if (confirmed) {
    await runAppleHomeAction(element, localize, () =>
      unpairHomeKitEntry(api, entryId)
    );
  }
};

export const confirmDeleteEntry = async (
  element: HTMLElement,
  localize: LocalizeFunc,
  api: HomeAssistantApi,
  entryId: string,
  kind: "bridge" | "accessory"
) => {
  const confirmed = await showConfirmationDialog(element, {
    title: localize(`ui.panel.config.apple_home.settings.delete_${kind}`),
    text: localize(`ui.panel.config.apple_home.settings.delete_${kind}_text`),
    confirmText: localize("ui.common.delete"),
    destructive: true,
  });
  if (
    confirmed &&
    (await runAppleHomeAction(element, localize, () =>
      deleteConfigEntry(api, entryId)
    ))
  ) {
    navigate(APPLE_HOME_PATH, { replace: true });
  }
};

/**
 * Goes back to the Apple Home page when what a page shows is gone, like a
 * bookmark to a bridge that was merged or deleted. Waits a moment first, as
 * a new bridge or accessory shows up shortly after it is created.
 */
export const leaveWhenGone = (element: HTMLElement, isGone: () => boolean) =>
  setTimeout(() => {
    if (element.isConnected && isGone()) {
      navigate(APPLE_HOME_PATH, { replace: true });
    }
  }, 3000);

/** Asks before leaving a page with changes that are not saved. */
export const confirmDiscardChanges = (
  element: HTMLElement,
  localize: LocalizeFunc,
  addHistory = true
) =>
  showConfirmationDialog(element, {
    addHistory,
    title: localize("ui.panel.config.apple_home.unsaved_title"),
    text: localize("ui.panel.config.apple_home.unsaved_text"),
    confirmText: localize("ui.common.leave"),
    dismissText: localize("ui.common.stay"),
    destructive: true,
  });

/**
 * Goes back from a page, asking first when it has changes that are not
 * saved. Asked here, since without history to go back to, the fallback
 * navigation does not ask.
 */
export const leavePage = async (
  element: HTMLElement,
  localize: LocalizeFunc,
  dirty: boolean,
  fallbackPath: string
) => {
  if (dirty && !(await confirmDiscardChanges(element, localize))) {
    return;
  }
  afterNextRender(() => goBack(fallbackPath));
};
