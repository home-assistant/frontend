import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import {
  DEFAULT_ENERGY_COLLECTION_KEY,
  getEnergyDataCollection,
  isBatterySource,
} from "../../../data/energy";
import type { BatterySourceTypeEnergyPreference } from "../../../data/energy";
import type { LovelaceViewConfig } from "../../../data/lovelace/config/view";
import type { HomeAssistant } from "../../../types";
import type { EnergyViewStrategyConfig } from "./energy-cards";
import {
  hasNowViewContent,
  hasPowerSources,
  hasResourceRateSource,
  isEnergyCardVisible,
  RATE_RESOURCES,
  RESOURCE_CARD_IDS,
} from "./energy-cards";
import type { LocalizeKeys } from "../../../common/translations/localize";
import { shouldShowFloorsAndAreas } from "./show-floors-and-areas";
import type { LovelaceSectionConfig } from "../../../data/lovelace/config/section";
import type { LovelaceBadgeConfig } from "../../../data/lovelace/config/badge";
import type { LovelaceStrategyDependency } from "../../lovelace/strategies/types";
import { getResourceDevices } from "../../../data/energy-resources";

@customElement("power-view-strategy")
export class PowerViewStrategy extends ReactiveElement {
  static registryDependencies: readonly LovelaceStrategyDependency[] = [];

  static async generate(
    _config: EnergyViewStrategyConfig,
    hass: HomeAssistant
  ): Promise<LovelaceViewConfig> {
    const collectionKey =
      _config.collection_key || DEFAULT_ENERGY_COLLECTION_KEY;
    const hidden = _config.hidden_cards;

    const energyCollection = getEnergyDataCollection(hass.connection, {
      callWS: hass.callWS,
      entities: hass.entities,
      states: hass.states,
      locale: hass.locale,
      config: hass.config,
      panelUrl: hass.panelUrl,
      key: collectionKey,
      // The "Now" view is real-time; roll its day period over at midnight.
      midnightRollover: true,
    });
    if (!energyCollection.prefs) {
      await energyCollection.refresh();
    }
    const prefs = energyCollection.prefs;

    const chartsSection: LovelaceSectionConfig = {
      type: "grid",
      cards: [],
    };
    const badges: LovelaceBadgeConfig[] = [];

    const view: LovelaceViewConfig = {
      type: "sections",
      sections: [chartsSection],
    };

    const hasPowerSrc = !!prefs && hasPowerSources(prefs);

    // No live power or flow-rate sources configured
    if (!prefs || !hasNowViewContent(prefs)) {
      return view;
    }

    if (hasPowerSrc) {
      badges.push({
        type: "power-total",
        collection_key: collectionKey,
      });
    }

    if (isEnergyCardVisible("now", "power-sources-graph", prefs, hidden)) {
      chartsSection.cards!.push({
        title: hass.localize("ui.panel.energy.cards.power_sources_graph_title"),
        type: "power-sources-graph",
        collection_key: collectionKey,
        grid_options: {
          columns: 36,
        },
      });
    }

    for (const { key: resource } of RATE_RESOURCES) {
      if (hasResourceRateSource(prefs, resource)) {
        badges.push({
          type: "energy-rate-total",
          resource,
          collection_key: collectionKey,
        });
      }
    }

    const batterySources = prefs.sources.filter(
      (s): s is BatterySourceTypeEnergyPreference =>
        isBatterySource(s) && !!s.stat_soc
    );
    batterySources.forEach((source) => {
      badges.push({
        type: "entity",
        entity: source.stat_soc!,
        ...(batterySources.length > 1 && {
          name: source.name,
          show_name: true,
        }),
      });
    });

    if (isEnergyCardVisible("now", "power-sankey", prefs, hidden)) {
      const showFloorsAndAreas = shouldShowFloorsAndAreas(
        getResourceDevices(prefs, "electricity"),
        hass,
        (d) => d.stat_rate
      );
      chartsSection.cards!.push({
        title: hass.localize("ui.panel.energy.cards.power_sankey_title"),
        type: "power-sankey",
        collection_key: collectionKey,
        group_by_floor: showFloorsAndAreas,
        group_by_area: showFloorsAndAreas,
        grid_options: {
          columns: 36,
        },
      });
    }

    for (const { key: resource } of RATE_RESOURCES) {
      if (
        !isEnergyCardVisible(
          "now",
          RESOURCE_CARD_IDS.flowSankey(resource),
          prefs,
          hidden
        )
      ) {
        continue;
      }
      const showFloorsAndAreas = shouldShowFloorsAndAreas(
        getResourceDevices(prefs, resource),
        hass,
        (d) => d.stat_rate
      );
      chartsSection.cards!.push({
        title: hass.localize(
          `ui.panel.energy.cards.${resource}_flow_sankey_title` as LocalizeKeys
        ),
        type: "energy-resource-flow-sankey",
        resource,
        collection_key: collectionKey,
        group_by_floor: showFloorsAndAreas,
        group_by_area: showFloorsAndAreas,
        grid_options: {
          columns: 36,
        },
      });
    }

    if (badges.length) {
      view.badges = badges;
    }

    return view;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "power-view-strategy": PowerViewStrategy;
  }
}
