import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import memoizeOne from "memoize-one";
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
import type { HomeAssistant } from "../../../types";
import type { TileCardConfig } from "../../lovelace/cards/types";
import { BINARY_STATE_ON } from "../../../common/const";
import { computeDomain } from "../../../common/entity/compute_domain";
import { getDeviceEntityDisplayLookup } from "../../../data/device/device_registry";
import { findBatteryChargingEntity } from "../../../data/entity/entity_registry";

export interface MaintenanceViewStrategyConfig {
  type: "maintenance";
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

const isBatterySensor = (
  states: HomeAssistant["states"],
  entityId: string,
  domain: "sensor" | "binary_sensor"
): boolean =>
  computeDomain(entityId) === domain &&
  states[entityId]?.attributes?.device_class === "battery";

export const findMaintenanceEntities = (
  sources: EntityFilterSources
): string[] => {
  const entityIds = findFilteredEntities(sources, maintenanceEntityFilters);

  // A device with a battery level doesn't need its battery binary sensor
  // listed too: both describe the same battery.
  const devicesWithBatteryLevel = new Set(
    entityIds
      .filter((entityId) => isBatterySensor(sources.states, entityId, "sensor"))
      .map((entityId) => sources.entities[entityId]?.device_id)
      .filter(Boolean)
  );

  return entityIds.filter((entityId) => {
    if (!isBatterySensor(sources.states, entityId, "binary_sensor")) {
      return true;
    }
    const deviceId = sources.entities[entityId]?.device_id;
    return !deviceId || !devicesWithBatteryLevel.has(deviceId);
  });
};

const LOW_BATTERY_THRESHOLD = 20;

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
    if (isNaN(stateValue) || stateValue > LOW_BATTERY_THRESHOLD) {
      return false;
    }

    const deviceId = entities[entityId]?.device_id;
    if (!deviceId) {
      return true;
    }

    const batteryChargingEntity = findBatteryChargingEntity(
      states,
      _deviceEntityLookup(entities)[deviceId] ?? []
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
  entityId: string
): TileCardConfig => {
  const deviceId = entities[entityId]?.device_id;
  if (!deviceId) {
    return { type: "tile", entity: entityId, name: { type: "entity" } };
  }
  const isProblem = states[entityId]?.attributes?.device_class === "problem";
  return {
    type: "tile",
    entity: entityId,
    name: isProblem
      ? [{ type: "device" }, { type: "entity" }]
      : { type: "device" },
  };
};

const processAreasForBattery = (
  areaIds: string[],
  hass: HomeAssistant,
  entities: string[]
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
        computeMaintenanceTileCard(hass.states, hass.entities, entityId)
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
  entities: string[]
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
      computeMaintenanceTileCard(hass.states, hass.entities, entityId)
    );
  }

  return cards;
};

@customElement("maintenance-view-strategy")
export class MaintenanceViewStrategy extends ReactiveElement {
  static async generate(
    _config: MaintenanceViewStrategyConfig,
    hass: HomeAssistant
  ): Promise<LovelaceViewConfig> {
    const areas = Object.values(hass.areas);
    const floors = Object.values(hass.floors);
    const hierarchy = getAreasFloorHierarchy(floors, areas);

    const sections: LovelaceSectionRawConfig[] = [];

    const entities = findMaintenanceEntities(hass);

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

      const areaCards = processAreasForBattery(areaIds, hass, entities);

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

      const areaCards = processAreasForBattery(hierarchy.areas, hass, entities);

      if (areaCards.length > 0) {
        section.cards!.push(...areaCards);
        sections.push(section);
      }
    }

    // Process unassigned entities
    const unassignedCards = processUnassignedEntities(hass, entities);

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
