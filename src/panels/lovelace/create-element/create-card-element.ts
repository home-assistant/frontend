import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import "../cards/hui-entity-card";
import "../cards/hui-entities-card";
import "../cards/hui-button-card";
import "../cards/hui-entity-button-card";
import "../cards/hui-glance-card";
import "../cards/hui-grid-card";
import "../cards/hui-light-card";
import "../cards/hui-sensor-card";
import "../cards/hui-thermostat-card";
import "../cards/hui-weather-forecast-card";
import "../cards/hui-tile-card";
import "../cards/hui-heading-card";
import {
  createLovelaceElement,
  getLovelaceElementClass,
  tryCreateLovelaceElement,
} from "./create-element-base";

const ALWAYS_LOADED_TYPES = new Set([
  "entity",
  "entities",
  "button",
  "entity-button",
  "glance",
  "grid",
  "section",
  "light",
  "sensor",
  "thermostat",
  "weather-forecast",
  "tile",
  "heading",
]);

const LAZY_LOAD_TYPES = {
  "alarm-panel": () => import("../cards/hui-alarm-panel-card"),
  area: () => import("../cards/hui-area-card"),
  calendar: () => import("../cards/hui-calendar-card"),
  conditional: () => import("../cards/hui-conditional-card"),
  "empty-state": () => import("../cards/hui-empty-state-card"),
  "energy-compare": () => import("../cards/energy/hui-energy-compare-card"),
  "energy-carbon-consumed-gauge": () =>
    import("../cards/energy/hui-energy-carbon-consumed-gauge-card"),
  "energy-date-selection": () =>
    import("../cards/energy/hui-energy-date-selection-card"),
  "energy-devices-graph": () =>
    import("../cards/energy/hui-energy-devices-graph-card"),
  "energy-devices-detail-graph": () =>
    import("../cards/energy/hui-energy-devices-detail-graph-card"),
  "energy-distribution": () =>
    import("../cards/energy/hui-energy-distribution-card"),
  "energy-resource-graph": () =>
    import("../cards/energy/hui-energy-resource-graph-card"),
  "energy-gas-graph": () =>
    import("../cards/energy/hui-energy-resource-graph-card"),
  "energy-heat-graph": () =>
    import("../cards/energy/hui-energy-resource-graph-card"),
  "energy-water-graph": () =>
    import("../cards/energy/hui-energy-resource-graph-card"),
  "energy-resource-sankey": () =>
    import("../cards/energy/hui-energy-resource-sankey-card"),
  "gas-sankey": () => import("../cards/energy/hui-energy-resource-sankey-card"),
  "heat-sankey": () =>
    import("../cards/energy/hui-energy-resource-sankey-card"),
  "water-sankey": () =>
    import("../cards/energy/hui-energy-resource-sankey-card"),
  "energy-resource-flow-sankey": () =>
    import("../cards/energy/hui-energy-resource-flow-sankey-card"),
  "gas-flow-sankey": () =>
    import("../cards/energy/hui-energy-resource-flow-sankey-card"),
  "heat-flow-sankey": () =>
    import("../cards/energy/hui-energy-resource-flow-sankey-card"),
  "water-flow-sankey": () =>
    import("../cards/energy/hui-energy-resource-flow-sankey-card"),
  "gas-devices-detail-graph": () =>
    import("../cards/energy/hui-energy-devices-detail-graph-card"),
  "heat-devices-detail-graph": () =>
    import("../cards/energy/hui-energy-devices-detail-graph-card"),
  "water-devices-detail-graph": () =>
    import("../cards/energy/hui-energy-devices-detail-graph-card"),
  "gas-devices-graph": () =>
    import("../cards/energy/hui-energy-devices-graph-card"),
  "heat-devices-graph": () =>
    import("../cards/energy/hui-energy-devices-graph-card"),
  "water-devices-graph": () =>
    import("../cards/energy/hui-energy-devices-graph-card"),
  "energy-grid-neutrality-gauge": () =>
    import("../cards/energy/hui-energy-grid-neutrality-gauge-card"),
  "energy-grid-balance": () =>
    import("../cards/energy/hui-energy-grid-balance-card"),
  "energy-solar-consumed-gauge": () =>
    import("../cards/energy/hui-energy-solar-consumed-gauge-card"),
  "energy-self-sufficiency-gauge": () =>
    import("../cards/energy/hui-energy-self-sufficiency-gauge-card"),
  "energy-solar-graph": () =>
    import("../cards/energy/hui-energy-solar-graph-card"),
  "energy-sources-table": () =>
    import("../cards/energy/hui-energy-sources-table-card"),
  "energy-usage-graph": () =>
    import("../cards/energy/hui-energy-usage-graph-card"),
  "energy-sankey": () => import("../cards/energy/hui-energy-sankey-card"),
  "power-sources-graph": () =>
    import("../cards/energy/hui-power-sources-graph-card"),
  "power-sankey": () => import("../cards/energy/hui-power-sankey-card"),
  "entity-filter": () => import("../cards/hui-entity-filter-card"),
  error: () => import("../cards/hui-error-card"),
  "home-summary": () => import("../cards/hui-home-summary-card"),
  shortcut: () => import("../cards/hui-shortcut-card"),
  "discovered-devices": () => import("../cards/hui-discovered-devices-card"),
  repairs: () => import("../cards/hui-repairs-card"),
  alert: () => import("../cards/hui-alert-card"),
  updates: () => import("../cards/hui-updates-card"),
  gauge: () => import("../cards/hui-gauge-card"),
  "history-graph": () => import("../cards/hui-history-graph-card"),
  "horizontal-stack": () => import("../cards/hui-horizontal-stack-card"),
  distribution: () => import("../cards/hui-distribution-card"),
  humidifier: () => import("../cards/hui-humidifier-card"),
  iframe: () => import("../cards/hui-iframe-card"),
  logbook: () => import("../cards/hui-logbook-card"),
  map: () => import("../cards/hui-map-card"),
  markdown: () => import("../cards/hui-markdown-card"),
  clock: () => import("../cards/hui-clock-card"),
  date: () => import("../cards/hui-date-card"),
  "media-control": () => import("../cards/hui-media-control-card"),
  "picture-elements": () => import("../cards/hui-picture-elements-card"),
  "picture-entity": () => import("../cards/hui-picture-entity-card"),
  "picture-glance": () => import("../cards/hui-picture-glance-card"),
  picture: () => import("../cards/hui-picture-card"),
  "plant-status": () => import("../cards/hui-plant-status-card"),
  "recovery-mode": () => import("../cards/hui-recovery-mode-card"),
  "toggle-group": () => import("../cards/hui-toggle-group-card"),
  "todo-list": () => import("../cards/hui-todo-list-card"),
  "timer-list": () => import("../cards/hui-timer-list-card"),
  "shopping-list": () => import("../cards/hui-shopping-list-card"),
  starting: () => import("../cards/hui-starting-card"),
  "statistics-graph": () => import("../cards/hui-statistics-graph-card"),
  statistic: () => import("../cards/hui-statistic-card"),
  "vertical-stack": () => import("../cards/hui-vertical-stack-card"),
};

/* How tall a card that loads its own code usually is, in pixels, measured
   with a short config in a section column. Its skeleton holds this height
   before the card's code has loaded, the first time anything of its type is
   shown. Cards not listed hold one row. */
const LAZY_LOAD_HEIGHTS = {
  "alarm-panel": 500,
  calendar: 376,
  "entity-filter": 170,
  gauge: 198,
  "history-graph": 287,
  humidifier: 312,
  logbook: 376,
  markdown: 80,
  "media-control": 152,
  "picture-elements": 200,
  "picture-entity": 200,
  "picture-glance": 200,
  "statistics-graph": 335,
  "todo-list": 164,
  "vertical-stack": 120,
} satisfies Partial<Record<keyof typeof LAZY_LOAD_TYPES, number>>;

const lazyLoadHeights = new Map(Object.entries(LAZY_LOAD_HEIGHTS));

export const estimatedCardHeight = (type?: string): number | undefined =>
  type ? lazyLoadHeights.get(type) : undefined;

// This will not return an error card but will throw the error
export const tryCreateCardElement = (config: LovelaceCardConfig) =>
  tryCreateLovelaceElement(
    "card",
    config,
    ALWAYS_LOADED_TYPES,
    LAZY_LOAD_TYPES,
    undefined,
    undefined
  );

export const createCardElement = (config: LovelaceCardConfig) =>
  createLovelaceElement(
    "card",
    config,
    ALWAYS_LOADED_TYPES,
    LAZY_LOAD_TYPES,
    undefined,
    undefined
  );

export const getCardElementClass = (type: string) =>
  getLovelaceElementClass(type, "card", ALWAYS_LOADED_TYPES, LAZY_LOAD_TYPES);
