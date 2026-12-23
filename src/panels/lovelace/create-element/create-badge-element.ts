import type { LovelaceBadgeConfig } from "../../../data/lovelace/config/badge";
import "../badges/hui-entity-badge";
import "../badges/hui-error-badge";
import {
  createLovelaceElement,
  getLovelaceElementClass,
  tryCreateLovelaceElement,
} from "./create-element-base";

const ALWAYS_LOADED_TYPES = new Set(["error", "entity"]);
const LAZY_LOAD_TYPES = {
  alert: () => import("../badges/hui-alert-badge"),
  "entity-filter": () => import("../badges/hui-entity-filter-badge"),
  shortcut: () => import("../badges/hui-shortcut-badge"),
  "state-label": () => import("../badges/hui-state-label-badge"),
  "power-total": () => import("../badges/energy/hui-power-total-badge"),
  "energy-rate-total": () =>
    import("../badges/energy/hui-energy-rate-total-badge"),
  "gas-total": () => import("../badges/energy/hui-energy-rate-total-badge"),
  "water-total": () => import("../badges/energy/hui-energy-rate-total-badge"),
  "zigbee-health": () => import("../badges/hui-zigbee-health-badge"),
};

// This will not return an error card but will throw the error
export const tryCreateBadgeElement = (config: LovelaceBadgeConfig) =>
  tryCreateLovelaceElement(
    "badge",
    config,
    ALWAYS_LOADED_TYPES,
    LAZY_LOAD_TYPES,
    undefined,
    "entity"
  );

export const createBadgeElement = (config: LovelaceBadgeConfig) =>
  createLovelaceElement(
    "badge",
    config,
    ALWAYS_LOADED_TYPES,
    LAZY_LOAD_TYPES,
    undefined,
    "entity"
  );

export const getBadgeElementClass = (type: string) =>
  getLovelaceElementClass(type, "badge", ALWAYS_LOADED_TYPES, LAZY_LOAD_TYPES);
