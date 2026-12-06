import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";

export type FireRiskLevel =
  "very_low" | "low" | "moderate" | "high" | "very_high" | "extreme";

export interface FireRiskEntityAttributes extends HassEntityStateAttributeBase {
  latitude?: number;
  longitude?: number;
  fire_weather_index?: number | null;
  options?: string[];
}

export interface FireRiskEntity extends HassEntityStateBase {
  attributes: FireRiskEntityAttributes;
}

// color mapping
export const FIRE_RISK_COLORS: Record<FireRiskLevel, string> = {
  very_low: "#2563eb",
  low: "#22c55e",
  moderate: "#eab308",
  high: "#f97316",
  very_high: "#dc2626",
  extreme: "#991b1b",
};

export const isFireRiskLevel = (value: unknown): value is FireRiskLevel =>
  typeof value === "string" &&
  Object.prototype.hasOwnProperty.call(FIRE_RISK_COLORS, value);

export const getFireRiskColor = (value: unknown): string =>
  isFireRiskLevel(value) ? FIRE_RISK_COLORS[value] : "#9ca3af";

// validating coordinates
export interface FireRiskLocation {
  latitude: number;
  longitude: number;
}

export const getFireRiskLocation = (
  entity?: FireRiskEntity
): FireRiskLocation | undefined => {
  const latitude = entity?.attributes.latitude;
  const longitude = entity?.attributes.longitude;

  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return undefined;
  }

  return { latitude, longitude };
};

// handling unavailable entities
export const isFireRiskAvailable = (entity?: FireRiskEntity): boolean =>
  entity !== undefined &&
  entity.state !== "unavailable" &&
  entity.state !== "unknown";

// validate fire weather index
export const getFireWeatherIndex = (
  entity?: FireRiskEntity
): number | undefined => {
  if (!isFireRiskAvailable(entity)) {
    return undefined;
  }

  const index = entity?.attributes.fire_weather_index;

  if (typeof index !== "number" || !Number.isFinite(index) || index < 0) {
    return undefined;
  }

  return index;
};

// sensor filtering
export const isFireRiskEntity = (entity: FireRiskEntity): boolean =>
  entity.entity_id.startsWith("sensor.") &&
  entity.attributes.device_class === "enum" &&
  Array.isArray(entity.attributes.options) &&
  entity.attributes.options.length === Object.keys(FIRE_RISK_COLORS).length &&
  new Set(entity.attributes.options).size ===
    Object.keys(FIRE_RISK_COLORS).length &&
  entity.attributes.options.every(isFireRiskLevel);
