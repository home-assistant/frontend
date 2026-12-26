import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import memoizeOne from "memoize-one";
import type { HassConfig } from "home-assistant-js-websocket";
import { getAreasFloorHierarchy } from "../../../common/areas/areas-floor-hierarchy";
import {
  findFilteredEntities,
  generateEntityFilter,
  type EntityFilter,
  type EntityFilterSources,
} from "../../../common/entity/entity_filter";
import { floorDefaultIcon } from "../../../components/ha-floor-icon";
import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import type { LovelaceSectionRawConfig } from "../../../data/lovelace/config/section";
import type { LovelaceViewConfig } from "../../../data/lovelace/config/view";
import type { HomeAssistant, HomeAssistantApi } from "../../../types";
import type { TileCardConfig } from "../../lovelace/cards/types";
import type {
  LovelaceStrategyDependency,
  LovelaceStrategyGenerateOptions,
} from "../../lovelace/strategies/types";
import { BINARY_STATE_ON } from "../../../common/const";
import { isBatteryLow } from "../../../common/entity/battery_low";
import { computeDomain } from "../../../common/entity/compute_domain";
import { getDeviceEntityDisplayLookup } from "../../../data/device/device_registry";
import {
  findBatteryChargingEntity,
  findBatteryLowEntity,
} from "../../../data/entity/entity_registry";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { getEnergyPreferences } from "../../../data/energy";
import { getHomeBatteryStateOfChargeEntities } from "../../../data/energy-battery";

export interface MaintenanceViewStrategyConfig {
  type: "maintenance";
  hidden?: string[];
}

export const maintenanceEntityFilters: EntityFilter[] = [
  {
    domain: "sensor",
    device_class: ["battery"],
  },
  {
    domain: "binary_sensor",
    device_class: ["battery", "problem"],
  },
];

/** Check whether an entity should be left out of the maintenance view. */
export const isExcludedFromMaintenance = (
  entities: HomeAssistant["entities"],
  homeBatteryStateOfChargeEntities: Set<string>,
  entityId: string
): boolean =>
  // A home battery runs low in normal operation, for example on winter days
  homeBatteryStateOfChargeEntities.has(entityId) ||
  // People charge their phones and tablets with the companion app themselves
  entities[entityId]?.platform === "mobile_app";

/** Find the entities the maintenance view tracks. */
export const findMaintenanceEntities = (
  sources: EntityFilterSources,
  homeBatteryStateOfChargeEntities: Set<string>,
  hiddenEntities?: string[]
): string[] =>
  findFilteredEntities(
    sources,
    maintenanceEntityFilters,
    hiddenEntities
  ).filter(
    (entityId) =>
      !isExcludedFromMaintenance(
        sources.entities,
        homeBatteryStateOfChargeEntities,
        entityId
      )
  );

/** Return the state of charge sensors of the home batteries in the energy settings. */
export const fetchHomeBatteryStateOfChargeEntities = async (
  callWS: HomeAssistantApi["callWS"],
  config: HassConfig
): Promise<Set<string>> => {
  if (!isComponentLoaded(config, "energy")) {
    return new Set();
  }
  // Fetching the preferences raises if energy is not configured
  const prefs = await getEnergyPreferences(callWS).catch(() => undefined);
  return getHomeBatteryStateOfChargeEntities(prefs);
};

const _deviceEntityLookup = memoizeOne((entities: HomeAssistant["entities"]) =>
  getDeviceEntityDisplayLookup(Object.values(entities))
);

export const filterLowBatteryEntities = (
  states: HomeAssistant["states"],
  entities: HomeAssistant["entities"],
  entityIds: string[]
): string[] => {
  return entityIds.filter((entityId) => {
    const state = states[entityId]?.state ?? "";

    if (computeDomain(entityId) === "binary_sensor") {
      const device_class = states[entityId]?.attributes?.device_class ?? "";
      return state === BINARY_STATE_ON && device_class === "battery";
    }

    const stateValue = parseFloat(state);
    if (
      isNaN(stateValue) ||
      !isBatteryLow(stateValue, states[entityId].attributes.battery_threshold)
    ) {
      return false;
    }

    const deviceId = entities[entityId]?.device_id;
    if (!deviceId) {
      return true;
    }

    const deviceEntities = _deviceEntityLookup(entities)[deviceId] ?? [];

    // A device that reports low itself overrules its percentage
    const lowEntity = findBatteryLowEntity(states, deviceEntities);
    const reportedLow = lowEntity && states[lowEntity.entity_id].state;
    if (reportedLow === "on" || reportedLow === "off") {
      return false;
    }

    const batteryChargingEntity = findBatteryChargingEntity(
      states,
      deviceEntities
    );
    const batteryCharging = batteryChargingEntity
      ? states[batteryChargingEntity.entity_id]
      : undefined;

    return batteryCharging?.state !== "on";
  });
};

export const filterProblemEntities = (
  states: HomeAssistant["states"],
  entityIds: string[]
): string[] =>
  entityIds.filter((entityId) => {
    const state = states[entityId]?.state ?? "";
    const device_class = states[entityId]?.attributes?.device_class ?? "";
    return device_class === "problem" && state === BINARY_STATE_ON;
  });

export const filterUnavailableBatteryEntities = (
  states: HomeAssistant["states"],
  entityIds: string[]
): string[] =>
  entityIds.filter((entityId) => {
    return states[entityId]?.state === "unavailable";
  });

const computeMaintenanceTileCard = (
  states: HomeAssistant["states"],
  entities: HomeAssistant["entities"],
  entityId: string,
  editMode: boolean
): TileCardConfig => {
  const isProblem = states[entityId]?.attributes?.device_class === "problem";
  const card: TileCardConfig = {
    type: "tile",
    entity: entityId,
    name: !entities[entityId]?.device_id
      ? { type: "entity" }
      : isProblem
        ? [{ type: "device" }, { type: "entity" }]
        : { type: "device" },
  };
  return editMode
    ? { ...card, metadata: { id: entityId, hideable: true } }
    : card;
};

const processAreasForBattery = (
  areaIds: string[],
  hass: HomeAssistant,
  entities: string[],
  editMode: boolean
): LovelaceCardConfig[] => {
  const cards: LovelaceCardConfig[] = [];

  for (const areaId of areaIds) {
    const area = hass.areas[areaId];
    if (!area) continue;

    const areaFilter = generateEntityFilter(
      hass.states,
      hass.entities,
      hass.devices,
      hass.areas,
      hass.floors,
      {
        area: area.area_id,
      }
    );
    const areaBatteryEntities = entities.filter(areaFilter);
    const areaCards: LovelaceCardConfig[] = [];

    for (const entityId of areaBatteryEntities) {
      areaCards.push(
        computeMaintenanceTileCard(
          hass.states,
          hass.entities,
          entityId,
          editMode
        )
      );
    }

    if (areaCards.length > 0) {
      cards.push({
        heading_style: "subtitle",
        type: "heading",
        heading: area.name,
        tap_action: hass.panels.home
          ? {
              action: "navigate",
              navigation_path: `/home/areas-${area.area_id}`,
            }
          : undefined,
      });
      cards.push(...areaCards);
    }
  }

  return cards;
};

const processUnassignedEntities = (
  hass: HomeAssistant,
  entities: string[],
  editMode: boolean
): LovelaceCardConfig[] => {
  const unassignedFilter = generateEntityFilter(
    hass.states,
    hass.entities,
    hass.devices,
    hass.areas,
    hass.floors,
    {
      area: null,
    }
  );
  const unassignedEntities = entities.filter(unassignedFilter);
  const cards: LovelaceCardConfig[] = [];

  for (const entityId of unassignedEntities) {
    cards.push(
      computeMaintenanceTileCard(hass.states, hass.entities, entityId, editMode)
    );
  }

  return cards;
};

@customElement("maintenance-view-strategy")
export class MaintenanceViewStrategy extends ReactiveElement {
  static registryDependencies: readonly LovelaceStrategyDependency[] = [
    "entities",
    "devices",
    "areas",
    "floors",
    "panels",
  ];

  static async generate(
    config: MaintenanceViewStrategyConfig,
    hass: HomeAssistant,
    options?: LovelaceStrategyGenerateOptions
  ): Promise<LovelaceViewConfig> {
    const editMode = Boolean(options?.editMode);
    const areas = Object.values(hass.areas);
    const floors = Object.values(hass.floors);
    const hierarchy = getAreasFloorHierarchy(floors, areas);

    const sections: LovelaceSectionRawConfig[] = [];

    const entities = findMaintenanceEntities(
      hass,
      await fetchHomeBatteryStateOfChargeEntities(hass.callWS, hass.config),
      config.hidden
    );

    const floorCount =
      hierarchy.floors.length + (hierarchy.areas.length ? 1 : 0);

    // Process floors
    for (const floorStructure of hierarchy.floors) {
      const floorId = floorStructure.id;
      const areaIds = floorStructure.areas;
      const floor = hass.floors[floorId];

      const section: LovelaceSectionRawConfig = {
        type: "grid",
        column_span: 2,
        cards: [
          {
            type: "heading",
            heading:
              floorCount > 1
                ? floor.name
                : hass.localize("ui.panel.lovelace.strategy.home.areas"),
            icon: floor.icon || floorDefaultIcon(floor),
          },
        ],
      };

      const areaCards = processAreasForBattery(
        areaIds,
        hass,
        entities,
        editMode
      );

      if (areaCards.length > 0) {
        section.cards!.push(...areaCards);
        sections.push(section);
      }
    }

    // Process unassigned areas
    if (hierarchy.areas.length > 0) {
      const section: LovelaceSectionRawConfig = {
        type: "grid",
        column_span: 2,
        cards: [
          {
            type: "heading",
            heading:
              floorCount > 1
                ? hass.localize(
                    "ui.panel.lovelace.strategy.maintenance.other_devices"
                  )
                : hass.localize("ui.panel.lovelace.strategy.home.areas"),
          },
        ],
      };

      const areaCards = processAreasForBattery(
        hierarchy.areas,
        hass,
        entities,
        editMode
      );

      if (areaCards.length > 0) {
        section.cards!.push(...areaCards);
        sections.push(section);
      }
    }

    // Process unassigned entities
    const unassignedCards = processUnassignedEntities(hass, entities, editMode);

    if (unassignedCards.length > 0) {
      const section: LovelaceSectionRawConfig = {
        type: "grid",
        column_span: 2,
        cards: [
          {
            type: "heading",
            heading:
              sections.length > 0
                ? hass.localize(
                    "ui.panel.lovelace.strategy.maintenance.other_devices"
                  )
                : hass.localize(
                    "ui.panel.lovelace.strategy.maintenance.devices"
                  ),
          },
          ...unassignedCards,
        ],
      };
      sections.push(section);
    }

    return {
      type: "sections",
      max_columns: 2,
      sections: sections,
    };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "maintenance-view-strategy": MaintenanceViewStrategy;
  }
}
