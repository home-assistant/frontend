import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import {
  DEFAULT_ENERGY_COLLECTION_KEY,
  getEnergyDataCollection,
} from "../../../data/energy";
import type { HomeAssistant } from "../../../types";
import type { LovelaceViewConfig } from "../../../data/lovelace/config/view";
import type { LovelaceStrategyDependency } from "../../lovelace/strategies/types";
import type { EnergyViewStrategyConfig } from "./energy-cards";
import {
  hasResourceSources,
  isEnergyCardVisible,
  RESOURCE_CARD_IDS,
} from "./energy-cards";
import { METERED_RESOURCES } from "../../../data/energy-resources";
import type { LocalizeKeys } from "../../../common/translations/localize";

@customElement("energy-overview-view-strategy")
export class EnergyOverviewViewStrategy extends ReactiveElement {
  static registryDependencies: readonly LovelaceStrategyDependency[] = [];

  static async generate(
    _config: EnergyViewStrategyConfig,
    hass: HomeAssistant
  ): Promise<LovelaceViewConfig> {
    const collectionKey =
      _config.collection_key || DEFAULT_ENERGY_COLLECTION_KEY;
    const hidden = _config.hidden_cards;

    const view: LovelaceViewConfig = {
      type: "sections",
      sections: [],
      dense_section_placement: true,
      max_columns: 3,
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

    // No energy sources available
    if (!prefs || (prefs.devices.length === 0 && prefs.sources.length === 0)) {
      return view;
    }

    view.sections!.push({
      type: "grid",
      column_span: 3,
      cards: [
        {
          type: "energy-compare",
          collection_key: collectionKey,
          grid_options: { columns: "full" },
        },
      ],
    });

    if (isEnergyCardVisible("overview", "energy-distribution", prefs, hidden)) {
      view.sections!.push({
        type: "grid",
        cards: [
          {
            title: hass.localize(
              "ui.panel.energy.cards.energy_distribution_title"
            ),
            type: "energy-distribution",
            collection_key: collectionKey,
          },
        ],
      });
    }

    if (
      isEnergyCardVisible("overview", "energy-sources-table", prefs, hidden)
    ) {
      view.sections!.push({
        type: "grid",
        cards: [
          {
            title: hass.localize(
              "ui.panel.energy.cards.energy_sources_table_title"
            ),
            type: "energy-sources-table",
            collection_key: collectionKey,
            show_only_totals: true,
          },
        ],
      });
    }

    if (isEnergyCardVisible("overview", "power-sources-graph", prefs, hidden)) {
      view.sections!.push({
        type: "grid",
        cards: [
          {
            title: hass.localize(
              "ui.panel.energy.cards.power_sources_graph_title"
            ),
            type: "power-sources-graph",
            collection_key: collectionKey,
            combine_sources: true,
            show_legend: false,
          },
        ],
      });
    }

    if (isEnergyCardVisible("overview", "energy-usage-graph", prefs, hidden)) {
      view.sections!.push({
        type: "grid",
        cards: [
          {
            title: hass.localize(
              "ui.panel.energy.cards.energy_usage_graph_title"
            ),
            type: "energy-usage-graph",
            collection_key: collectionKey,
            combine_sources: true,
          },
        ],
      });
    }

    for (const { key: resource } of METERED_RESOURCES) {
      if (
        !isEnergyCardVisible(
          "overview",
          RESOURCE_CARD_IDS.graph(resource),
          prefs,
          hidden
        )
      ) {
        continue;
      }
      view.sections!.push({
        type: "grid",
        cards: [
          hasResourceSources(prefs, resource)
            ? {
                title: hass.localize(
                  `ui.panel.energy.cards.energy_${resource}_graph_title` as LocalizeKeys
                ),
                type: "energy-resource-graph",
                resource,
                collection_key: collectionKey,
                combine_sources: true,
              }
            : {
                title: hass.localize(
                  `ui.panel.energy.cards.${resource}_sankey_title` as LocalizeKeys
                ),
                type: "energy-resource-sankey",
                resource,
                collection_key: collectionKey,
              },
        ],
      });
    }

    return view;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "energy-overview-view-strategy": EnergyOverviewViewStrategy;
  }
}
