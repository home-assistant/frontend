import type {
  BatteryDirectionsRateConfig,
  BatteryDirectionsSourceTypeEnergyPreference,
  BatterySourceTypeEnergyPreference,
  RateConfig,
} from "../../../../data/energy";
import {
  getBatteryEnergyStatIds,
  isBatteryDirections,
} from "../../../../data/energy";
import { deepEqual } from "../../../../common/util/deep-equal";

export type PowerType = "none" | "standard" | "inverted" | "two_sensors";

export type BatteryMode = "total" | "directions";

type EnergyKey = "stat_energy_from" | "stat_energy_to";

export const BATTERY_DIRECTIONS = [
  {
    key: "from_grid",
    energy: "stat_energy_from_grid",
    power: "stat_rate_from_grid",
    charge: true,
  },
  {
    key: "from_solar",
    energy: "stat_energy_from_solar",
    power: "stat_rate_from_solar",
    charge: true,
  },
  {
    key: "to_home",
    energy: "stat_energy_to_home",
    power: "stat_rate_to_home",
    charge: false,
  },
  {
    key: "to_grid",
    energy: "stat_energy_to_grid",
    power: "stat_rate_to_grid",
    charge: false,
  },
] as const satisfies readonly {
  key: string;
  energy: keyof BatteryDirectionsSourceTypeEnergyPreference;
  power: keyof BatteryDirectionsRateConfig;
  charge: boolean;
}[];

export type BatteryDirection = (typeof BATTERY_DIRECTIONS)[number];

export const getBatteryMode = (
  source?: BatterySourceTypeEnergyPreference
): BatteryMode | undefined =>
  source ? (isBatteryDirections(source) ? "directions" : "total") : undefined;

/**
 * Extracts the power type from a RateConfig object.
 */
export function getPowerTypeFromConfig(
  powerConfig?: RateConfig,
  statRate?: string
): PowerType {
  if (powerConfig) {
    if (powerConfig.stat_rate_inverted) {
      return "inverted";
    }
    if (powerConfig.stat_rate_from || powerConfig.stat_rate_to) {
      return "two_sensors";
    }
    if (powerConfig.stat_rate) {
      return "standard";
    }
  } else if (statRate) {
    // Legacy format - treat as standard
    return "standard";
  }
  return "none";
}

/**
 * Creates an initial RateConfig from existing config or legacy stat_rate.
 */
export function getInitialPowerConfig(
  powerConfig?: RateConfig,
  statRate?: string
): RateConfig {
  if (powerConfig) {
    return { ...powerConfig };
  }
  if (statRate) {
    return { stat_rate: statRate };
  }
  return {};
}

/**
 * Checks that the power config is complete for the selected power type.
 */
export function isPowerConfigValid(
  powerType: PowerType,
  powerConfig: RateConfig
): boolean {
  switch (powerType) {
    case "none":
      return true;
    case "standard":
      return !!powerConfig.stat_rate;
    case "inverted":
      return !!powerConfig.stat_rate_inverted;
    case "two_sensors":
      return !!powerConfig.stat_rate_from && !!powerConfig.stat_rate_to;
    default:
      return false;
  }
}

/**
 * Checks whether the power type or power sensors differ from the saved ones.
 */
export function isPowerChanged(
  powerType: PowerType,
  powerConfig: RateConfig,
  savedConfig?: RateConfig,
  savedStatRate?: string
): boolean {
  return (
    powerType !== getPowerTypeFromConfig(savedConfig, savedStatRate) ||
    !deepEqual(powerConfig, getInitialPowerConfig(savedConfig, savedStatRate))
  );
}

/**
 * Checks whether the energy statistics differ from the saved ones.
 */
export function isEnergyChanged(
  source: Partial<Record<EnergyKey, string | null>>,
  saved?: Partial<Record<EnergyKey, string | null>>
): boolean {
  return (["stat_energy_from", "stat_energy_to"] as const).some(
    (key) => (source[key] || undefined) !== (saved?.[key] || undefined)
  );
}

/**
 * Returns a power sensor of the power config, if the power type has one.
 */
export function getPowerSensor(
  powerType: PowerType,
  powerConfig: RateConfig
): string | undefined {
  switch (powerType) {
    case "standard":
      return powerConfig.stat_rate;
    case "inverted":
      return powerConfig.stat_rate_inverted;
    case "two_sensors":
      return powerConfig.stat_rate_from || powerConfig.stat_rate_to;
    default:
      return undefined;
  }
}

/**
 * Builds an exclude list for power statistics from existing sources.
 */
export function buildPowerExcludeList(
  sources: { stat_rate?: string; rate_config?: RateConfig }[],
  currentPowerConfig: RateConfig,
  currentStatRate?: string
): string[] {
  const powerIds: string[] = [];

  sources.forEach((entry) => {
    if (entry.stat_rate) powerIds.push(entry.stat_rate);
    if (entry.rate_config) {
      powerIds.push(
        ...Object.values(entry.rate_config).filter((id): id is string => !!id)
      );
    }
  });

  const currentPowerIds = [
    currentPowerConfig.stat_rate,
    currentPowerConfig.stat_rate_inverted,
    currentPowerConfig.stat_rate_from,
    currentPowerConfig.stat_rate_to,
    currentStatRate,
  ].filter(Boolean) as string[];

  return powerIds.filter((id) => !currentPowerIds.includes(id));
}

/**
 * Returns the statistics the other batteries use in either mode. The edited
 * battery can't reuse them.
 */
export function buildBatteryExcludeList(
  sources: BatterySourceTypeEnergyPreference[],
  current?: BatterySourceTypeEnergyPreference
): string[] {
  const currentIndex = current
    ? sources.findIndex((source) => deepEqual(source, current))
    : -1;
  return sources.flatMap((source, index) => {
    if (index === currentIndex) {
      return [];
    }
    const { charge, discharge } = getBatteryEnergyStatIds(source);
    return [
      ...charge,
      ...discharge,
      source.stat_rate,
      ...Object.values(source.rate_config ?? {}),
    ].filter((id): id is string => !!id);
  });
}

const isDirectionPowerConfig = (
  config: RateConfig | BatteryDirectionsRateConfig
): config is BatteryDirectionsRateConfig =>
  BATTERY_DIRECTIONS.some(
    ({ power }) => !!(config as BatteryDirectionsRateConfig)[power]
  );

/**
 * Returns the entity id of the power sensor the backend generated for a saved
 * source, if any. Inverted, two sensor and battery direction configs get such
 * a helper, its entity id is stored in `stat_rate`. Returns nothing while the
 * config differs from the saved one, as the helper doesn't match the edited
 * config yet.
 */
export function getPowerHelperEntityId(
  source:
    | {
        stat_rate?: string;
        rate_config?: RateConfig | BatteryDirectionsRateConfig;
      }
    | undefined,
  currentPowerConfig: RateConfig | BatteryDirectionsRateConfig
): string | undefined {
  if (!source?.stat_rate || !source.rate_config) {
    return undefined;
  }
  if (!isDirectionPowerConfig(source.rate_config)) {
    const savedPowerType = getPowerTypeFromConfig(source.rate_config);
    if (savedPowerType !== "inverted" && savedPowerType !== "two_sensors") {
      return undefined;
    }
  }
  if (!deepEqual(source.rate_config, currentPowerConfig)) {
    return undefined;
  }
  return source.stat_rate;
}
