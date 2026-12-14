import type { HassEntityStates } from "home-assistant-js-websocket";
import type {
  EnergyPreferences,
  EnergyResourceType,
  MeteredResourceType,
} from "./energy";
import { getResourceUnitClass } from "./energy";
import type { EnergyUsageUnitClass } from "./energy-resources";
import { ENERGY_RESOURCES } from "./energy-resources";
import type { StatisticsMetaData } from "./recorder";

export type EnergySuggestionSlot =
  | "grid_import"
  | "grid_export"
  | "solar"
  | "battery_charge"
  | "battery_discharge"
  | "home"
  | "device"
  | MeteredResourceType
  | `device_${MeteredResourceType}`;

export type EnergySuggestionTab = EnergyResourceType;

export interface EnergyMeterSuggestion {
  statisticId: string;
  tab: EnergySuggestionTab;
  // The user picks one when there is more than one.
  slots: EnergySuggestionSlot[];
}

export interface EnergySuggestionInput {
  statistics: StatisticsMetaData[];
  preferences: EnergyPreferences;
  states: HassEntityStates;
  dismissed?: string[];
}

export interface EnergySuggestionEditor {
  /** The editor page under the tab that adds the meter */
  kind: "grid" | "solar" | "battery" | "home" | "device" | MeteredResourceType;
  /** The field of the new item the meter is preselected in */
  stat: "stat_energy_from" | "stat_energy_to" | "stat_consumption";
}

const ELECTRICITY_SUGGESTION_EDITORS: Partial<
  Record<EnergySuggestionSlot, EnergySuggestionEditor>
> = {
  grid_import: { kind: "grid", stat: "stat_energy_from" },
  grid_export: { kind: "grid", stat: "stat_energy_to" },
  solar: { kind: "solar", stat: "stat_energy_from" },
  battery_charge: { kind: "battery", stat: "stat_energy_to" },
  battery_discharge: { kind: "battery", stat: "stat_energy_from" },
  home: { kind: "home", stat: "stat_energy_to" },
};

export const getSuggestionEditor = (
  slot: EnergySuggestionSlot
): EnergySuggestionEditor =>
  ELECTRICITY_SUGGESTION_EDITORS[slot] ??
  (slot === "device" || slot.startsWith("device_")
    ? { kind: "device", stat: "stat_consumption" }
    : { kind: slot as MeteredResourceType, stat: "stat_energy_from" });

// The dashboard has one whole-home meter at most.
const electricitySlots = (hasHome: boolean): EnergySuggestionSlot[] => [
  "grid_import",
  "grid_export",
  "solar",
  "battery_charge",
  "battery_discharge",
  ...(hasHome ? [] : (["home"] as const)),
  "device",
];

const resourceSlots = (
  resource: EnergyResourceType,
  hasHome: boolean
): EnergySuggestionSlot[] =>
  resource === "electricity"
    ? electricitySlots(hasHome)
    : [resource, `device_${resource}`];

/**
 * The resource a sensor of a device and unit class is suggested for. A device
 * class that more resources measure, like energy, goes to the first of them.
 */
const SUGGESTION_RESOURCES = new Map<string, EnergyResourceType>();
for (const resource of ENERGY_RESOURCES) {
  for (const [unitClass, deviceClasses] of Object.entries(
    resource.deviceClasses
  )) {
    for (const deviceClass of deviceClasses) {
      const key = `${deviceClass}/${unitClass}`;
      if (!SUGGESTION_RESOURCES.has(key)) {
        SUGGESTION_RESOURCES.set(key, resource.key);
      }
    }
  }
}

/** Whether the suggestions can offer meters for a resource */
export const hasEnergySuggestions = (resource: EnergyResourceType) =>
  [...SUGGESTION_RESOURCES.values()].includes(resource);

const collectStatisticIds = (value: unknown, ids: Set<string>) => {
  if (Array.isArray(value)) {
    value.forEach((item) => collectStatisticIds(item, ids));
    return;
  }
  if (!value || typeof value !== "object") {
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    if (key.startsWith("stat_") && typeof item === "string" && item) {
      ids.add(item);
    } else if (typeof item === "object") {
      collectStatisticIds(item, ids);
    }
  }
};

export const configuredStatisticIds = (
  preferences: EnergyPreferences
): Set<string> => {
  const ids = new Set<string>();
  collectStatisticIds(preferences, ids);
  return ids;
};

/**
 * Energy, gas and water sensors with statistics that aren't in the energy
 * preferences yet. The device class decides the tab; the user picks the slot.
 */
export const computeEnergySuggestions = (
  input: EnergySuggestionInput
): EnergyMeterSuggestion[] => {
  const configured = configuredStatisticIds(input.preferences);
  const dismissed = new Set(input.dismissed);
  const sourceOf = (id: string) => input.states[id]?.attributes.source;
  const configuredSources = new Set([...configured].map(sourceOf));
  const metadata = Object.fromEntries(
    input.statistics.map((meta) => [meta.statistic_id, meta])
  );
  // All meters of a resource share one unit class.
  const unitClasses = Object.fromEntries(
    ENERGY_RESOURCES.map((resource) => [
      resource.key,
      getResourceUnitClass(resource.key, input.preferences, metadata),
    ])
  ) as Record<EnergyResourceType, EnergyUsageUnitClass | undefined>;
  const hasHome = input.preferences.sources.some(
    (source) => source.type === "home"
  );

  const suggestions: EnergyMeterSuggestion[] = [];
  for (const meta of input.statistics) {
    const statisticId = meta.statistic_id;
    if (
      !meta.has_sum ||
      configured.has(statisticId) ||
      configured.has(sourceOf(statisticId)) ||
      configuredSources.has(statisticId) ||
      dismissed.has(statisticId)
    ) {
      continue;
    }
    const deviceClass = input.states[statisticId]?.attributes.device_class;
    const resource = SUGGESTION_RESOURCES.get(
      `${deviceClass}/${meta.unit_class}`
    );
    if (
      resource &&
      (!unitClasses[resource] || unitClasses[resource] === meta.unit_class)
    ) {
      suggestions.push({
        statisticId,
        tab: resource,
        slots: resourceSlots(resource, hasHome),
      });
    }
  }
  return suggestions;
};

/**
 * The dismissed statistics with the new ones added, dropping statistics that
 * no longer exist.
 */
export const updateDismissedSuggestions = (
  dismissed: string[],
  statisticIds: string[],
  statistics: StatisticsMetaData[]
): string[] => {
  const existing = new Set(statistics.map((meta) => meta.statistic_id));
  return [
    ...dismissed.filter((id) => !statisticIds.includes(id) && existing.has(id)),
    ...statisticIds,
  ];
};

/** The dismissed statistics without the restored one. */
export const restoreDismissedSuggestion = (
  dismissed: string[],
  statisticId: string
): string[] => dismissed.filter((id) => id !== statisticId);
