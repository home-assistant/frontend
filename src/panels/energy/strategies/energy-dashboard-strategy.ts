import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import {
  DEFAULT_ENERGY_COLLECTION_KEY,
  DEFAULT_POWER_COLLECTION_KEY,
  EMPTY_PREFERENCES,
  getEnergyDataCollection,
} from "../../../data/energy";
import type { EnergyPreferences } from "../../../data/energy";
import type { LovelaceStrategyConfig } from "../../../data/lovelace/config/strategy";
import type { LovelaceConfig } from "../../../data/lovelace/config/types";
import type { LovelaceStrategyViewConfig } from "../../../data/lovelace/config/view";
import type { LocalizeKeys } from "../../../common/translations/localize";
import type { HomeAssistant } from "../../../types";
import type { LovelaceStrategyDependency } from "../../lovelace/strategies/types";
import type { EnergyViewPath } from "./energy-cards";
import {
  hasDeviceConsumption,
  hasEnergySource,
  hasNowViewContent,
  hasPowerSources,
  hasResourceContent,
  isEnergyViewEmpty,
} from "./energy-cards";
import {
  ENERGY_RESOURCES,
  isMeteredResource,
} from "../../../data/energy-resources";

const OVERVIEW_VIEW = {
  path: "overview",
  strategy: {
    type: "energy-overview",
    collection_key: DEFAULT_ENERGY_COLLECTION_KEY,
  },
} as LovelaceStrategyViewConfig;

const POWER_VIEW = {
  path: "now",
  strategy: {
    type: "power",
    collection_key: DEFAULT_POWER_COLLECTION_KEY,
  },
} as LovelaceStrategyViewConfig;

const WIZARD_VIEW = {
  type: "panel",
  path: "setup",
  cards: [{ type: "custom:energy-setup-wizard-card" }],
};

export interface EnergyDashboardStrategyConfig extends LovelaceStrategyConfig {
  type: "energy";
  default_collection?: string;
  hidden_cards?: string[];
}

@customElement("energy-dashboard-strategy")
export class EnergyDashboardStrategy extends ReactiveElement {
  static registryDependencies: readonly LovelaceStrategyDependency[] = [];

  static async generate(
    _config: EnergyDashboardStrategyConfig,
    hass: HomeAssistant
  ): Promise<LovelaceConfig> {
    const prefs = await fetchEnergyPrefs(hass, _config.default_collection);

    if (!prefs || (prefs.devices.length === 0 && prefs.sources.length === 0)) {
      await import("../cards/energy-setup-wizard-card");
      return {
        views: [WIZARD_VIEW],
      };
    }

    const hidden = _config.hidden_cards;

    const resourceViews = ENERGY_RESOURCES.filter((resource) =>
      isMeteredResource(resource.key)
        ? hasResourceContent(prefs, resource.key)
        : hasEnergySource(prefs) || hasDeviceConsumption(prefs)
    ).map((resource): LovelaceStrategyViewConfig => ({
      path: resource.key,
      strategy: {
        type: resource.viewStrategy ?? "energy-resource",
        resource: resource.key,
        collection_key: DEFAULT_ENERGY_COLLECTION_KEY,
      },
    }));

    const overviewResourceCount = ENERGY_RESOURCES.filter((resource) =>
      isMeteredResource(resource.key)
        ? hasResourceContent(prefs, resource.key)
        : hasEnergySource(prefs)
    ).length;

    const candidateViews: LovelaceStrategyViewConfig[] = [...resourceViews];
    if (hasNowViewContent(prefs)) {
      candidateViews.push(POWER_VIEW);
    }
    if (hasPowerSources(prefs) || overviewResourceCount > 1) {
      candidateViews.unshift(OVERVIEW_VIEW);
    }

    // Drop a view (tab) when every card it would render has been hidden, so we
    // don't show an empty tab. Keep at least one view so the dashboard never
    // renders blank and the customize entry stays reachable.
    let views = candidateViews.filter(
      (view) => !isEnergyViewEmpty(view.path as EnergyViewPath, prefs, hidden)
    );
    if (views.length === 0) {
      views = candidateViews;
    }

    return {
      views: views.map((view) => ({
        ...view,
        strategy: { ...view.strategy, hidden_cards: hidden },
        title:
          view.title ||
          hass.localize(`ui.panel.energy.title.${view.path}` as LocalizeKeys),
      })),
    };
  }

  static noEditor = true;
}

async function fetchEnergyPrefs(
  hass: HomeAssistant,
  defaultCollection?: string
): Promise<EnergyPreferences> {
  const collection = getEnergyDataCollection(hass.connection, {
    callWS: hass.callWS,
    entities: hass.entities,
    states: hass.states,
    locale: hass.locale,
    config: hass.config,
    panelUrl: hass.panelUrl,
    key: defaultCollection || DEFAULT_ENERGY_COLLECTION_KEY,
    // When landing directly on the "Now" view this warms its real-time
    // collection, so it must be created with midnight rollover too.
    midnightRollover: defaultCollection === DEFAULT_POWER_COLLECTION_KEY,
  });

  return await new Promise<EnergyPreferences>((resolve) => {
    const unsub = collection.subscribe((data) => {
      unsub();
      resolve(data.prefs || EMPTY_PREFERENCES);
    });
  });
}

declare global {
  interface HTMLElementTagNameMap {
    "energy-dashboard-strategy": EnergyDashboardStrategy;
  }
}
