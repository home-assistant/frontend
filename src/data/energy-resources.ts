import {
  mdiDevices,
  mdiFire,
  mdiLightningBolt,
  mdiRadiator,
  mdiWater,
} from "@mdi/js";
import type { HassConfig, HassEntities } from "home-assistant-js-websocket";
import type { HomeAssistant } from "../types";
import type {
  DeviceConsumptionEnergyPreference,
  EnergyData,
  EnergyInfo,
  EnergyPreferences,
  EnergyResourceType,
  EnergySource,
  MeteredResourceType,
  MeterSourceTypeEnergyPreference,
} from "./energy";
import { getBatteryEnergyStatIds, getFossilEnergyConsumption } from "./energy";

export type EnergyUsageUnitClass = "energy" | "volume" | "mass";

export type EnergyRateUnitClass = "power" | "volume_flow_rate";

export interface EnergyExtraDataContext {
  callWS: HomeAssistant["callWS"];
  entities: HomeAssistant["entities"];
  states: HassEntities;
  prefs: EnergyPreferences;
  info: EnergyInfo;
  period: "5minute" | "hour" | "day" | "month";
  start: Date;
  end?: Date;
  startCompare?: Date;
  endCompare?: Date;
}

export type EnergyExtraData = Pick<
  EnergyData,
  | "co2SignalEntity"
  | "fossilEnergyConsumption"
  | "fossilEnergyConsumptionCompare"
>;

export interface EnergyResourceDefinition {
  key: EnergyResourceType;
  sourceTypes: EnergySource["type"][];
  usageUnitClasses: EnergyUsageUnitClass[];
  /** Sensor device classes per usage unit class, the first one lists its units */
  deviceClasses: Partial<Record<EnergyUsageUnitClass, string[]>>;
  rateUnitClass?: EnergyRateUnitClass;
  defaultUnit: (unitClass: string, isMetric: boolean) => string;
  /** The dashboard shows usage in this unit, whatever the sensors use */
  fixedUnit?: string;
  /** Rates are shown in L/min or gal/min instead of the unit of the sensor */
  fixedRateUnit?: boolean;
  /** Rate statistics are fetched for the dashboard */
  fetchRates: boolean;
  /** Unit that a fixed price is per, instead of the unit of the sensor */
  priceUnit?: (config: HassConfig) => string;
  icon: string;
  deviceIcon?: string;
  colorVar: string;
  docsPath: string;
  deviceDocsPath: string;
  viewStrategy?: string;
  /** Statistics a source measures the resource with, without costs */
  getSourceStatIds: (source: EnergySource) => string[];
  fetchExtraData?: (
    context: EnergyExtraDataContext
  ) => Promise<EnergyExtraData>;
}

const meterStatIds = (source: EnergySource) =>
  "stat_energy_from" in source && source.stat_energy_from
    ? [source.stat_energy_from]
    : [];

const electricityStatIds = (source: EnergySource): string[] => {
  switch (source.type) {
    case "grid":
      return [source.stat_energy_from, source.stat_energy_to].filter(
        (id): id is string => !!id
      );
    case "solar":
      return [source.stat_energy_from];
    case "home":
      return [source.stat_energy_to];
    case "battery": {
      const { charge, discharge } = getBatteryEnergyStatIds(source);
      return [...discharge, ...charge];
    }
    default:
      return [];
  }
};

const findCo2SignalEntity = (
  entities: HomeAssistant["entities"],
  states: HassEntities
): string | undefined => {
  for (const entity of Object.values(entities)) {
    if (entity.platform !== "co2signal") {
      continue;
    }
    // The integration offers 2 entities. We want the % one.
    const co2State = states[entity.entity_id];
    if (co2State?.attributes.unit_of_measurement === "%") {
      return co2State.entity_id;
    }
  }
  return undefined;
};

const fetchFossilEnergyConsumption = async ({
  callWS,
  entities,
  states,
  prefs,
  period,
  start,
  end,
  startCompare,
  endCompare,
}: EnergyExtraDataContext): Promise<EnergyExtraData> => {
  const co2SignalEntity = findCo2SignalEntity(entities, states);
  if (co2SignalEntity === undefined) {
    return {};
  }
  const consumptionStatIds = prefs.sources.flatMap((source) =>
    source.type === "grid" && source.stat_energy_from
      ? [source.stat_energy_from]
      : []
  );
  const [fossilEnergyConsumption, fossilEnergyConsumptionCompare] =
    await Promise.all([
      getFossilEnergyConsumption(
        callWS,
        start,
        consumptionStatIds,
        co2SignalEntity,
        end,
        period
      ),
      startCompare
        ? getFossilEnergyConsumption(
            callWS,
            startCompare,
            consumptionStatIds,
            co2SignalEntity,
            endCompare,
            period
          )
        : undefined,
    ]);
  return {
    co2SignalEntity,
    fossilEnergyConsumption,
    fossilEnergyConsumptionCompare,
  };
};

export const ENERGY_RESOURCES: readonly EnergyResourceDefinition[] = [
  {
    key: "electricity",
    sourceTypes: ["grid", "solar", "battery", "home"],
    usageUnitClasses: ["energy"],
    deviceClasses: { energy: ["energy"] },
    rateUnitClass: "power",
    defaultUnit: () => "kWh",
    fixedUnit: "kWh",
    fetchRates: true,
    icon: mdiLightningBolt,
    deviceIcon: mdiDevices,
    colorVar: "--energy-grid-consumption-color",
    docsPath: "/docs/energy/electricity-grid/",
    deviceDocsPath: "/docs/energy/individual-devices/",
    viewStrategy: "energy",
    getSourceStatIds: electricityStatIds,
    fetchExtraData: fetchFossilEnergyConsumption,
  },
  {
    key: "gas",
    sourceTypes: ["gas"],
    usageUnitClasses: ["volume", "energy"],
    deviceClasses: { volume: ["gas"], energy: ["energy"] },
    rateUnitClass: "volume_flow_rate",
    defaultUnit: (unitClass, isMetric) =>
      unitClass === "energy" ? "kWh" : isMetric ? "m³" : "ft³",
    fetchRates: true,
    icon: mdiFire,
    colorVar: "--energy-gas-color",
    docsPath: "/docs/energy/gas/",
    deviceDocsPath: "/docs/energy/gas/#individual-gas-devices",
    getSourceStatIds: meterStatIds,
  },
  {
    key: "water",
    sourceTypes: ["water"],
    usageUnitClasses: ["volume"],
    deviceClasses: { volume: ["water"] },
    rateUnitClass: "volume_flow_rate",
    defaultUnit: (_unitClass, isMetric) => (isMetric ? "L" : "gal"),
    fixedRateUnit: true,
    fetchRates: true,
    priceUnit: (config) => (config.unit_system.volume === "gal" ? "gal" : "m³"),
    icon: mdiWater,
    colorVar: "--energy-water-color",
    docsPath: "/docs/energy/water/",
    deviceDocsPath: "/docs/energy/water/#individual-water-devices",
    getSourceStatIds: meterStatIds,
  },
  {
    key: "heat",
    sourceTypes: ["heat"],
    usageUnitClasses: ["energy"],
    deviceClasses: { energy: ["energy"] },
    rateUnitClass: "power",
    defaultUnit: () => "kWh",
    fixedUnit: "kWh",
    // No card shows heat power yet
    fetchRates: false,
    priceUnit: () => "kWh",
    icon: mdiRadiator,
    colorVar: "--energy-heat-color",
    docsPath: "/docs/energy/heat/",
    deviceDocsPath: "/docs/energy/heat/#individual-heat-devices",
    getSourceStatIds: meterStatIds,
  },
];

export const ENERGY_RESOURCE_MAP = Object.fromEntries(
  ENERGY_RESOURCES.map((resource) => [resource.key, resource])
) as Record<EnergyResourceType, EnergyResourceDefinition>;

export const METERED_RESOURCES = ENERGY_RESOURCES.filter(
  (
    resource
  ): resource is EnergyResourceDefinition & {
    key: MeteredResourceType;
  } => resource.key !== "electricity"
);

export const isMeteredResource = (
  resource: string
): resource is MeteredResourceType =>
  METERED_RESOURCES.some((definition) => definition.key === resource);

export const isMeterSource = (
  source: EnergySource
): source is MeterSourceTypeEnergyPreference => isMeteredResource(source.type);

/** The resource a source type measures */
export const getSourceResource = (
  type: EnergySource["type"]
): EnergyResourceType =>
  ENERGY_RESOURCES.find((resource) => resource.sourceTypes.includes(type))!.key;

export function getResourceSources<T extends MeteredResourceType>(
  prefs: EnergyPreferences,
  resource: T
): MeterSourceTypeEnergyPreference<T>[];
export function getResourceSources(
  prefs: EnergyPreferences,
  resource: EnergyResourceType
): EnergySource[];
export function getResourceSources(
  prefs: EnergyPreferences,
  resource: EnergyResourceType
): EnergySource[] {
  const { sourceTypes } = ENERGY_RESOURCE_MAP[resource];
  return prefs.sources.filter((source) => sourceTypes.includes(source.type));
}

export const getResourceDevices = (
  prefs: EnergyPreferences,
  resource: EnergyResourceType
): DeviceConsumptionEnergyPreference[] =>
  prefs.devices.filter((device) => device.resource === resource);

/** The preferences with the devices of a resource replaced */
export const setResourceDevices = (
  prefs: EnergyPreferences,
  resource: EnergyResourceType,
  devices: DeviceConsumptionEnergyPreference[]
): EnergyPreferences => {
  const remaining = [...devices];
  // The devices take the places of the old ones, so the others keep theirs
  const kept = prefs.devices.flatMap((device) =>
    device.resource !== resource
      ? [device]
      : remaining.length
        ? [remaining.shift()!]
        : []
  );
  return { ...prefs, devices: [...kept, ...remaining] };
};

/** Statistics that measure the usage of a resource, from sources and devices */
export const getResourceUsageStatIds = (
  prefs: EnergyPreferences,
  resource: EnergyResourceType
): string[] => {
  const definition = ENERGY_RESOURCE_MAP[resource];
  return [
    ...getResourceSources(prefs, resource).flatMap((source) =>
      definition.getSourceStatIds(source)
    ),
    ...getResourceDevices(prefs, resource).map(
      (device) => device.stat_consumption
    ),
  ];
};

/** Statistics that measure the rate of a resource, from sources and devices */
export const getResourceRateStatIds = (
  prefs: EnergyPreferences,
  resource: EnergyResourceType
): string[] =>
  [
    ...getResourceSources(prefs, resource).map((source) => source.stat_rate),
    ...getResourceDevices(prefs, resource).map((device) => device.stat_rate),
  ].filter((id): id is string => !!id);

/** The device class that units of a unit class are looked up with */
export const getUnitClassDeviceClass = (
  resource: EnergyResourceType,
  unitClass: string
): string =>
  ENERGY_RESOURCE_MAP[resource].deviceClasses[
    unitClass as EnergyUsageUnitClass
  ]?.[0] ?? unitClass;
