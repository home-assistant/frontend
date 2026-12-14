import type { LocalizeKeys } from "../../../common/translations/localize";
import type {
  EnergyPreferences,
  EnergyResourceType,
  GridSourceTypeEnergyPreference,
  MeteredResourceType,
} from "../../../data/energy";
import {
  isBatterySource,
  isGridSource,
  isHomeSource,
  isSolarSource,
} from "../../../data/energy";
import {
  getResourceDevices,
  getResourceSources,
  METERED_RESOURCES,
} from "../../../data/energy-resources";
import type { LovelaceStrategyConfig } from "../../../data/lovelace/config/strategy";

/** Strategy config shared by the per-view energy strategies. */
export interface EnergyViewStrategyConfig extends LovelaceStrategyConfig {
  collection_key?: string;
  hidden_cards?: string[];
}

export type EnergyViewPath = "overview" | "now" | EnergyResourceType;

// --- Applicability helpers -------------------------------------------------
// Source-shape predicates shared by the catalog entries below, the view
// strategies (for view-level decisions and badges), and the dashboard
// strategy. Card applicability itself lives in the catalog: strategies decide
// whether to emit a card through `isEnergyCardVisible()`, so they never
// re-derive these conditions inline and can never disagree with the catalog.

export const hasGridSource = (prefs: EnergyPreferences): boolean =>
  prefs.sources.some(
    (source): source is GridSourceTypeEnergyPreference =>
      isGridSource(source) &&
      (!!source.stat_energy_from || !!source.stat_energy_to)
  );

export const hasReturn = (prefs: EnergyPreferences): boolean =>
  prefs.sources.some(
    (source) => isGridSource(source) && !!source.stat_energy_to
  );

export const hasSolar = (prefs: EnergyPreferences): boolean =>
  prefs.sources.some(isSolarSource);

export const hasHomeSource = (prefs: EnergyPreferences): boolean =>
  prefs.sources.some(isHomeSource);

export const hasBattery = (prefs: EnergyPreferences): boolean =>
  prefs.sources.some(isBatterySource);

/** Any electricity-relevant source: grid, solar, or battery. */
export const hasEnergySource = (prefs: EnergyPreferences): boolean =>
  hasGridSource(prefs) ||
  hasSolar(prefs) ||
  hasBattery(prefs) ||
  hasHomeSource(prefs);

export const hasDeviceConsumption = (prefs: EnergyPreferences): boolean =>
  getResourceDevices(prefs, "electricity").length > 0;

export const hasPowerSources = (prefs: EnergyPreferences): boolean =>
  prefs.sources.some((source) => {
    if (isHomeSource(source) && !!source.stat_rate) return true;
    if (isSolarSource(source) && source.stat_rate) return true;
    if (isBatterySource(source) && source.stat_rate) return true;
    if (isGridSource(source)) {
      return !!source.stat_rate || !!source.rate_config;
    }
    return false;
  });

export const hasPowerDevices = (prefs: EnergyPreferences): boolean =>
  getResourceDevices(prefs, "electricity").some((device) => device.stat_rate);

export const hasResourceSources = (
  prefs: EnergyPreferences,
  resource: MeteredResourceType
): boolean => getResourceSources(prefs, resource).length > 0;

export const hasResourceDevices = (
  prefs: EnergyPreferences,
  resource: MeteredResourceType
): boolean => getResourceDevices(prefs, resource).length > 0;

export const hasResourceContent = (
  prefs: EnergyPreferences,
  resource: MeteredResourceType
): boolean =>
  hasResourceSources(prefs, resource) || hasResourceDevices(prefs, resource);

export const hasResourceRateSource = (
  prefs: EnergyPreferences,
  resource: MeteredResourceType
): boolean =>
  getResourceSources(prefs, resource).some((source) => !!source.stat_rate);

export const hasResourceRateDevices = (
  prefs: EnergyPreferences,
  resource: MeteredResourceType
): boolean =>
  getResourceDevices(prefs, resource).some((device) => !!device.stat_rate);

/** Metered resources with live rates on the Now view */
export const RATE_RESOURCES = METERED_RESOURCES.filter(
  (resource) => resource.rateUnitClass && resource.fetchRates
);

/** Whether the Now view has any live power or flow-rate content to show. */
export const hasNowViewContent = (prefs: EnergyPreferences): boolean =>
  hasPowerSources(prefs) ||
  hasPowerDevices(prefs) ||
  RATE_RESOURCES.some(
    ({ key }) =>
      hasResourceRateSource(prefs, key) || hasResourceRateDevices(prefs, key)
  );

// --- Card catalog ----------------------------------------------------------

/**
 * Catalog ids of the cards of a metered resource. They keep the card types the
 * resources had before the cards were shared, so hidden card keys stay valid.
 */
export const RESOURCE_CARD_IDS = {
  graph: (resource: MeteredResourceType) => `energy-${resource}-graph`,
  sourcesTable: "energy-sources-table",
  devicesDetailGraph: (resource: MeteredResourceType) =>
    `${resource}-devices-detail-graph`,
  devicesGraph: (resource: MeteredResourceType) => `${resource}-devices-graph`,
  sankey: (resource: MeteredResourceType) => `${resource}-sankey`,
  flowSankey: (resource: MeteredResourceType) => `${resource}-flow-sankey`,
};

export interface EnergyCardCatalogEntry {
  /** Stable identifier and storage token: `<view>.<cardId>`. */
  key: string;
  view: EnergyViewPath;
  /** Localize key for the label shown in the customise dialog. */
  labelKey: LocalizeKeys;
  /** Whether this card is emitted for the given preferences. */
  isApplicable: (prefs: EnergyPreferences) => boolean;
}

export const energyCardKey = (view: EnergyViewPath, cardId: string): string =>
  `${view}.${cardId}`;

const entry = (
  view: EnergyViewPath,
  cardId: string,
  labelKey: LocalizeKeys,
  isApplicable: (prefs: EnergyPreferences) => boolean
): EnergyCardCatalogEntry => ({
  key: energyCardKey(view, cardId),
  view,
  labelKey,
  isApplicable,
});

export const ENERGY_CARD_CATALOG: readonly EnergyCardCatalogEntry[] = [
  // --- Overview ---
  entry(
    "overview",
    "energy-distribution",
    "ui.panel.energy.cards.energy_distribution_title",
    (p) => hasGridSource(p) || hasBattery(p) || hasSolar(p)
  ),
  entry(
    "overview",
    "energy-sources-table",
    "ui.panel.energy.cards.energy_sources_table_title",
    (p) => p.sources.length > 0
  ),
  entry(
    "overview",
    "power-sources-graph",
    "ui.panel.energy.cards.power_sources_graph_title",
    (p) => hasPowerSources(p)
  ),
  entry(
    "overview",
    "energy-usage-graph",
    "ui.panel.energy.cards.energy_usage_graph_title",
    (p) => hasGridSource(p) || hasBattery(p) || hasHomeSource(p)
  ),
  // One toggle gates each resource row, which renders its usage graph
  // (sources) or, with only devices, its sankey.
  ...METERED_RESOURCES.map(({ key }) =>
    entry(
      "overview",
      RESOURCE_CARD_IDS.graph(key),
      `ui.panel.energy.cards.energy_${key}_graph_title`,
      (p) => hasResourceContent(p, key)
    )
  ),

  // --- Electricity ---
  entry(
    "electricity",
    "energy-distribution",
    "ui.panel.energy.cards.energy_distribution_title",
    (p) => hasGridSource(p) || hasBattery(p) || hasSolar(p)
  ),
  entry(
    "electricity",
    "energy-grid-balance",
    "ui.panel.energy.cards.energy_grid_balance_title",
    (p) => hasGridSource(p) && hasReturn(p)
  ),
  entry(
    "electricity",
    "energy-grid-neutrality-gauge",
    "ui.panel.energy.cards.energy_grid_neutrality_gauge_title",
    (p) => hasReturn(p)
  ),
  entry(
    "electricity",
    "energy-solar-consumed-gauge",
    "ui.panel.energy.cards.energy_solar_consumed_gauge_title",
    (p) => hasSolar(p) && hasReturn(p)
  ),
  entry(
    "electricity",
    "energy-self-sufficiency-gauge",
    "ui.panel.energy.cards.energy_self_sufficiency_gauge_title",
    (p) => hasSolar(p) && hasGridSource(p)
  ),
  entry(
    "electricity",
    "energy-carbon-consumed-gauge",
    "ui.panel.energy.cards.energy_carbon_consumed_gauge_title",
    (p) => hasGridSource(p)
  ),
  entry(
    "electricity",
    "energy-usage-graph",
    "ui.panel.energy.cards.energy_usage_graph_title",
    (p) => hasGridSource(p) || hasBattery(p) || hasHomeSource(p)
  ),
  entry(
    "electricity",
    "energy-solar-graph",
    "ui.panel.energy.cards.energy_solar_graph_title",
    (p) => hasSolar(p)
  ),
  entry(
    "electricity",
    "energy-sources-table",
    "ui.panel.energy.cards.energy_sources_table_title",
    (p) => hasGridSource(p) || hasSolar(p) || hasBattery(p) || hasHomeSource(p)
  ),
  entry(
    "electricity",
    "energy-devices-detail-graph",
    "ui.panel.energy.cards.energy_devices_detail_graph_title",
    (p) => hasDeviceConsumption(p)
  ),
  entry(
    "electricity",
    "energy-devices-graph",
    "ui.panel.energy.cards.energy_devices_graph_title",
    (p) => hasDeviceConsumption(p)
  ),
  entry(
    "electricity",
    "energy-sankey",
    "ui.panel.energy.cards.energy_sankey_title",
    (p) => hasDeviceConsumption(p)
  ),

  ...METERED_RESOURCES.flatMap(({ key }) => [
    entry(
      key,
      RESOURCE_CARD_IDS.graph(key),
      `ui.panel.energy.cards.energy_${key}_graph_title`,
      (p) => hasResourceSources(p, key)
    ),
    entry(
      key,
      RESOURCE_CARD_IDS.sourcesTable,
      "ui.panel.energy.cards.energy_sources_table_title",
      (p) => hasResourceSources(p, key)
    ),
    entry(
      key,
      RESOURCE_CARD_IDS.devicesDetailGraph(key),
      "ui.panel.energy.cards.energy_devices_detail_graph_title",
      (p) => hasResourceDevices(p, key)
    ),
    entry(
      key,
      RESOURCE_CARD_IDS.devicesGraph(key),
      "ui.panel.energy.cards.energy_devices_graph_title",
      (p) => hasResourceDevices(p, key)
    ),
    entry(
      key,
      RESOURCE_CARD_IDS.sankey(key),
      `ui.panel.energy.cards.${key}_sankey_title`,
      (p) => hasResourceDevices(p, key)
    ),
  ]),

  // --- Now (power) ---
  entry(
    "now",
    "power-sources-graph",
    "ui.panel.energy.cards.power_sources_graph_title",
    (p) => hasPowerSources(p)
  ),
  entry(
    "now",
    "power-sankey",
    "ui.panel.energy.cards.power_sankey_title",
    (p) => hasPowerDevices(p)
  ),
  ...RATE_RESOURCES.map(({ key }) =>
    entry(
      "now",
      RESOURCE_CARD_IDS.flowSankey(key),
      `ui.panel.energy.cards.${key}_flow_sankey_title` as LocalizeKeys,
      (p) => hasResourceRateDevices(p, key)
    )
  ),
];

// --- Lookup helpers --------------------------------------------------------

const ENERGY_CARD_CATALOG_BY_KEY = new Map<string, EnergyCardCatalogEntry>(
  ENERGY_CARD_CATALOG.map((c) => [c.key, c])
);

/** The catalog entry for a `(view, cardId)` pair, or undefined if unknown. */
export const energyCardEntry = (
  view: EnergyViewPath,
  cardId: string
): EnergyCardCatalogEntry | undefined =>
  ENERGY_CARD_CATALOG_BY_KEY.get(energyCardKey(view, cardId));

export const isEnergyCardHidden = (
  view: EnergyViewPath,
  cardId: string,
  hidden: string[] | undefined
): boolean => !!hidden?.includes(energyCardKey(view, cardId));

/**
 * Single source of truth for whether a view strategy should emit a card: the
 * card must be in the catalog, apply to the current preferences, and not be
 * hidden by the user. Strategies call this instead of re-deriving the
 * applicability conditions inline, so the catalog and the strategies can never
 * disagree on what "applicable" means.
 */
export const isEnergyCardVisible = (
  view: EnergyViewPath,
  cardId: string,
  prefs: EnergyPreferences,
  hidden: string[] | undefined
): boolean => {
  const cardEntry = energyCardEntry(view, cardId);
  return (
    !!cardEntry &&
    cardEntry.isApplicable(prefs) &&
    !hidden?.includes(cardEntry.key)
  );
};

/** Keys of all catalog cards that apply to the given preferences for a view. */
export const applicableEnergyCardKeys = (
  view: EnergyViewPath,
  prefs: EnergyPreferences
): string[] =>
  ENERGY_CARD_CATALOG.filter(
    (c) => c.view === view && c.isApplicable(prefs)
  ).map((c) => c.key);

/** True when a view has applicable cards but every one of them is hidden. */
export const isEnergyViewEmpty = (
  view: EnergyViewPath,
  prefs: EnergyPreferences,
  hidden: string[] | undefined
): boolean => {
  const applicable = applicableEnergyCardKeys(view, prefs);
  return (
    applicable.length > 0 && applicable.every((key) => hidden?.includes(key))
  );
};
