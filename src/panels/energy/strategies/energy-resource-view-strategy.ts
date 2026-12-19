import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import type { LocalizeKeys } from "../../../common/translations/localize";
import type { MeteredResourceType } from "../../../data/energy";
import {
  DEFAULT_ENERGY_COLLECTION_KEY,
  getEnergyDataCollection,
  hasCombinableEnergySources,
} from "../../../data/energy";
import { getResourceDevices } from "../../../data/energy-resources";
import type { LovelaceSectionConfig } from "../../../data/lovelace/config/section";
import type { LovelaceViewConfig } from "../../../data/lovelace/config/view";
import type { HomeAssistant } from "../../../types";
import type { LovelaceStrategyDependency } from "../../lovelace/strategies/types";
import type { EnergyViewStrategyConfig } from "./energy-cards";
import {
  hasResourceContent,
  isEnergyCardVisible,
  RESOURCE_CARD_IDS,
} from "./energy-cards";
import { shouldShowFloorsAndAreas } from "./show-floors-and-areas";

export interface EnergyResourceViewStrategyConfig extends EnergyViewStrategyConfig {
  resource: MeteredResourceType;
}

@customElement("energy-resource-view-strategy")
export class EnergyResourceViewStrategy extends ReactiveElement {
  static registryDependencies: readonly LovelaceStrategyDependency[] = [];

  static async generate(
    config: EnergyResourceViewStrategyConfig,
    hass: HomeAssistant
  ): Promise<LovelaceViewConfig> {
    const { resource } = config;
    const collectionKey =
      config.collection_key || DEFAULT_ENERGY_COLLECTION_KEY;
    const hidden = config.hidden_cards;

    const view: LovelaceViewConfig = {
      type: "sections",
      max_columns: 3,
      sections: [{ type: "grid", cards: [], column_span: 3 }],
      footer: {
        card: {
          type: "energy-date-selection",
          collection_key: collectionKey,
          opening_direction: "right",
          vertical_opening_direction: "up",
        },
      },
    };

    const energyCollection = getEnergyDataCollection(hass.connection, {
      callWS: hass.callWS,
      entities: hass.entities,
      states: hass.states,
      locale: hass.locale,
      config: hass.config,
      panelUrl: hass.panelUrl,
      key: collectionKey,
    });
    if (!energyCollection.prefs) {
      await energyCollection.refresh();
    }
    const prefs = energyCollection.prefs;

    if (!prefs || !hasResourceContent(prefs, resource)) {
      return view;
    }

    if (hasCombinableEnergySources(prefs, [resource])) {
      view.footer!.card!.show_combine_sources = true;
      energyCollection.setDefaultCombineSources(false);
    }

    const section = view.sections![0] as LovelaceSectionConfig;
    const isVisible = (cardId: string) =>
      isEnergyCardVisible(resource, cardId, prefs, hidden);

    section.cards!.push({
      type: "energy-compare",
      collection_key: collectionKey,
      grid_options: {
        columns: 36,
      },
    });

    if (isVisible(RESOURCE_CARD_IDS.graph(resource))) {
      section.cards!.push({
        title: hass.localize(
          `ui.panel.energy.cards.energy_${resource}_graph_title` as LocalizeKeys
        ),
        type: "energy-resource-graph",
        resource,
        collection_key: collectionKey,
        grid_options: {
          columns: 24,
        },
      });
    }

    if (isVisible(RESOURCE_CARD_IDS.sourcesTable)) {
      section.cards!.push({
        title: hass.localize(
          "ui.panel.energy.cards.energy_sources_table_title"
        ),
        type: "energy-sources-table",
        collection_key: collectionKey,
        types: [resource],
        grid_options: {
          columns: 12,
        },
      });
    }

    if (isVisible(RESOURCE_CARD_IDS.devicesDetailGraph(resource))) {
      section.cards!.push({
        title: hass.localize(
          "ui.panel.energy.cards.energy_devices_detail_graph_title"
        ),
        type: "energy-devices-detail-graph",
        resource,
        collection_key: collectionKey,
        grid_options: {
          columns: 36,
        },
      });
    }

    if (isVisible(RESOURCE_CARD_IDS.devicesGraph(resource))) {
      section.cards!.push({
        title: hass.localize(
          "ui.panel.energy.cards.energy_devices_graph_title"
        ),
        type: "energy-devices-graph",
        resource,
        collection_key: collectionKey,
        grid_options: {
          columns: 12,
        },
      });
    }

    if (isVisible(RESOURCE_CARD_IDS.sankey(resource))) {
      const showFloorsAndAreas = shouldShowFloorsAndAreas(
        getResourceDevices(prefs, resource),
        hass,
        (d) => d.stat_consumption
      );
      section.cards!.push({
        title: hass.localize(
          `ui.panel.energy.cards.${resource}_sankey_title` as LocalizeKeys
        ),
        type: "energy-resource-sankey",
        resource,
        collection_key: collectionKey,
        group_by_floor: showFloorsAndAreas,
        group_by_area: showFloorsAndAreas,
        grid_options: {
          columns: 24,
        },
      });
    }

    return view;
  }
}

// Saved views may still use the strategy types from before the generic view
const resourceViewStrategy = (resource: MeteredResourceType) =>
  class extends ReactiveElement {
    static registryDependencies: readonly LovelaceStrategyDependency[] = [];

    static generate(
      config: EnergyViewStrategyConfig,
      hass: HomeAssistant
    ): Promise<LovelaceViewConfig> {
      return EnergyResourceViewStrategy.generate({ ...config, resource }, hass);
    }
  };

@customElement("gas-view-strategy")
export class GasViewStrategy extends resourceViewStrategy("gas") {}

@customElement("water-view-strategy")
export class WaterViewStrategy extends resourceViewStrategy("water") {}

@customElement("heat-view-strategy")
export class HeatViewStrategy extends resourceViewStrategy("heat") {}

declare global {
  interface HTMLElementTagNameMap {
    "energy-resource-view-strategy": EnergyResourceViewStrategy;
    "gas-view-strategy": GasViewStrategy;
    "water-view-strategy": WaterViewStrategy;
    "heat-view-strategy": HeatViewStrategy;
  }
}
