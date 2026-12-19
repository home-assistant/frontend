import type { HassEntityState } from "home-assistant-js-websocket";
import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import { getAreasFloorHierarchy } from "../../../common/areas/areas-floor-hierarchy";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { ALERT_DOMAINS } from "../../../common/entity/alert_active";
import { computeDomain } from "../../../common/entity/compute_domain";
import {
  findFilteredEntities,
  generateEntityFilter,
  type EntityFilter,
  type EntityFilterSources,
} from "../../../common/entity/entity_filter";
import { computeStateDomain } from "../../../common/entity/compute_state_domain";
import { floorDefaultIcon } from "../../../components/ha-floor-icon";
import type { CustomActionConfig } from "../../../data/lovelace/config/action";
import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import type {
  LovelaceSectionConfig,
  LovelaceSectionRawConfig,
} from "../../../data/lovelace/config/section";
import type { LovelaceViewConfig } from "../../../data/lovelace/config/view";
import type { SecurityAlertEntityConfig } from "../../../data/frontend";
import type { HomeAssistant } from "../../../types";
import type {
  EmptyStateCardConfig,
  LogbookCardConfig,
} from "../../lovelace/cards/types";
import { computeAreaTileCardConfig } from "../../lovelace/strategies/areas/helpers/areas-strategy-helper";
import { computeFavoriteCardConfig } from "../../lovelace/strategies/helpers/favorite-cards";
import type { LovelaceGridOptions } from "../../lovelace/types";
import type {
  LovelaceStrategyDependency,
  LovelaceStrategyGenerateOptions,
} from "../../lovelace/strategies/types";
import { computeSecurityAlertCardConfig } from "./security-alerts";

export interface SecurityViewStrategyConfig {
  type: "security";
  alert_entities?: SecurityAlertEntityConfig[];
  favorite_entities?: string[];
  hidden?: string[];
}

export type SecurityPanelActionType = "edit_favorites" | "edit_alerts";

export interface SecurityPanelActionConfig extends CustomActionConfig {
  security_panel: { type: SecurityPanelActionType };
}

export const securityEntityFilters: EntityFilter[] = [
  {
    domain: "camera",
    entity_category: "none",
  },
  {
    domain: "alarm_control_panel",
    entity_category: "none",
  },
  {
    domain: "lock",
    entity_category: "none",
  },
  {
    domain: "cover",
    device_class: ["door", "garage", "gate", "window"],
    entity_category: "none",
  },
  {
    domain: "binary_sensor",
    device_class: [
      // Locks
      "lock",
      // Openings
      "door",
      "window",
      "garage_door",
      "opening",
      // Safety
      "carbon_monoxide",
      "gas",
      "glass_break",
      "heat",
      "moisture",
      "safety",
      "smoke",
      "tamper",
    ],
    entity_category: "none",
  },
  // We also want the tamper sensors when they are diagnostic
  {
    domain: "binary_sensor",
    device_class: ["tamper"],
    entity_category: "diagnostic",
  },
];

export const findSecurityEntities = (
  sources: EntityFilterSources,
  hiddenEntities?: string[]
): string[] =>
  findFilteredEntities(sources, securityEntityFilters, hiddenEntities);

export const isSecurityPanelEntity = (
  states: HomeAssistant["states"],
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"],
  areas: HomeAssistant["areas"],
  floors: HomeAssistant["floors"],
  stateObj: HassEntityState
): boolean =>
  securityEntityFilters.some((filter) =>
    generateEntityFilter(
      states,
      entities,
      devices,
      areas,
      floors,
      filter
    )(stateObj.entity_id)
  );

const securityPanelAction = (
  type: SecurityPanelActionType
): SecurityPanelActionConfig => ({
  action: "fire-dom-event",
  security_panel: { type },
});

const computeEditHeadingOptions = (
  hass: HomeAssistant,
  type: SecurityPanelActionType
): Partial<LovelaceCardConfig> => ({
  metadata: { id: type, interactive: true },
  badges: [
    {
      type: "button",
      icon: "mdi:pencil",
      label: hass.localize(`ui.panel.lovelace.strategy.security.${type}`),
      tap_action: securityPanelAction(type),
    },
  ],
});

const computeEmptyZoneCard = (
  hass: HomeAssistant,
  type: SecurityPanelActionType,
  columns: LovelaceGridOptions["columns"]
): EmptyStateCardConfig => ({
  type: "empty-state",
  placeholder: true,
  metadata: { id: `${type}_empty`, interactive: true },
  grid_options: { columns },
  buttons: [
    {
      icon: "mdi:plus",
      text: hass.localize(
        type === "edit_favorites"
          ? "ui.panel.lovelace.strategy.security.add_favorites"
          : "ui.panel.lovelace.strategy.security.add_alert_entities"
      ),
      tap_action: securityPanelAction(type),
    },
  ],
});

const processAreasForSecurity = (
  areaIds: string[],
  hass: HomeAssistant,
  entities: string[],
  computeCard: (entityId: string) => LovelaceCardConfig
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
    const areaCards = entities.filter(areaFilter).map(computeCard);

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
  computeCard: (entityId: string) => LovelaceCardConfig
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
  return entities.filter(unassignedFilter).map(computeCard);
};

@customElement("security-view-strategy")
export class SecurityViewStrategy extends ReactiveElement {
  static registryDependencies: readonly LovelaceStrategyDependency[] = [
    "entities",
    "devices",
    "areas",
    "floors",
    "panels",
  ];

  static async generate(
    config: SecurityViewStrategyConfig,
    hass: HomeAssistant,
    options?: LovelaceStrategyGenerateOptions
  ): Promise<LovelaceViewConfig> {
    const editMode = Boolean(options?.editMode);
    const areas = Object.values(hass.areas);
    const floors = Object.values(hass.floors);
    const hierarchy = getAreasFloorHierarchy(floors, areas);

    const sections: LovelaceSectionRawConfig[] = [];

    const entities = findSecurityEntities(hass, config.hidden);

    const computeTileCard = computeAreaTileCardConfig(hass, false);
    const computeCard = editMode
      ? (entityId: string): LovelaceCardConfig => ({
          ...computeTileCard(entityId),
          metadata: { id: entityId, hideable: true },
        })
      : computeTileCard;

    const favoriteEntities = (config.favorite_entities ?? []).filter(
      (entityId) =>
        hass.states[entityId] &&
        isSecurityPanelEntity(
          hass.states,
          hass.entities,
          hass.devices,
          hass.areas,
          hass.floors,
          hass.states[entityId]
        )
    );

    if (favoriteEntities.length > 0 || editMode) {
      sections.push({
        type: "grid",
        column_span: 2,
        cards: [
          {
            type: "heading",
            heading: hass.localize(
              "ui.panel.lovelace.strategy.security.favorites"
            ),
            heading_style: "title",
            ...(editMode && computeEditHeadingOptions(hass, "edit_favorites")),
          },
          ...favoriteEntities.map(computeFavoriteCardConfig),
          ...(favoriteEntities.length === 0
            ? [computeEmptyZoneCard(hass, "edit_favorites", "full")]
            : []),
        ],
      });
    }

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

      const areaCards = processAreasForSecurity(
        areaIds,
        hass,
        entities,
        computeCard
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
                ? hass.localize("ui.panel.lovelace.strategy.home.other_areas")
                : hass.localize("ui.panel.lovelace.strategy.home.areas"),
          },
        ],
      };

      const areaCards = processAreasForSecurity(
        hierarchy.areas,
        hass,
        entities,
        computeCard
      );

      if (areaCards.length > 0) {
        section.cards!.push(...areaCards);
        sections.push(section);
      }
    }

    // Process unassigned entities
    const unassignedCards = processUnassignedEntities(
      hass,
      entities,
      computeCard
    );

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
                    "ui.panel.lovelace.strategy.security.other_devices"
                  )
                : hass.localize("ui.panel.lovelace.strategy.security.devices"),
          },
          ...unassignedCards,
        ],
      };
      sections.push(section);
    }

    // Build sidebar with activity log
    const hasLogbook = isComponentLoaded(hass.config, "logbook");

    // Collect person entity IDs
    const personEntities = Object.keys(hass.states).filter(
      (entityId) => computeStateDomain(hass.states[entityId]) === "person"
    );

    const logbookEntityIds = [...entities, ...personEntities];

    const sidebarSections: LovelaceSectionConfig[] = [];

    const alertCards = (config.alert_entities ?? [])
      .filter((alertEntity) =>
        ALERT_DOMAINS.includes(computeDomain(alertEntity.entity))
      )
      .map((alertEntity) =>
        computeSecurityAlertCardConfig(
          hass.states[alertEntity.entity],
          alertEntity
        )
      );

    const anyAlertActive = alertCards.length
      ? [
          {
            condition: "or" as const,
            conditions: alertCards.map((alertCard) => ({
              condition: "and" as const,
              conditions: alertCard.visibility!,
            })),
          },
        ]
      : undefined;

    if (alertCards.length || editMode) {
      sidebarSections.push({
        type: "grid",
        visibility: editMode ? undefined : anyAlertActive,
        cards: [
          {
            type: "heading",
            heading: hass.localize(
              "ui.panel.lovelace.strategy.security.active_alerts"
            ),
            heading_style: "title",
            ...(editMode && computeEditHeadingOptions(hass, "edit_alerts")),
          },
          ...alertCards.map((alertCard) => ({
            ...alertCard,
            visibility: editMode ? undefined : alertCard.visibility,
            grid_options: { columns: 12 },
          })),
          ...(alertCards.length === 0
            ? [computeEmptyZoneCard(hass, "edit_alerts", 12)]
            : []),
        ] satisfies LovelaceCardConfig[],
      });
    }

    const hasLogbookSection = hasLogbook && logbookEntityIds.length > 0;
    if (hasLogbookSection) {
      sidebarSections.push({
        type: "grid",
        cards: [
          {
            type: "heading",
            heading: hass.localize(
              "ui.panel.lovelace.strategy.security.activity"
            ),
            heading_style: "title",
          } as LovelaceCardConfig,
          {
            type: "logbook",
            target: {
              entity_id: logbookEntityIds,
            },
            hours_to_show: 24,
            grid_options: { columns: 12 },
          } satisfies LogbookCardConfig,
        ],
      });
    }

    return {
      type: "sections",
      max_columns: 3,
      sections: sections,
      ...(sidebarSections.length > 0 && {
        sidebar: {
          sections: sidebarSections,
          ...(!hasLogbookSection && !editMode && anyAlertActive
            ? { visibility: anyAlertActive }
            : {}),
          content_label: hass.localize(
            "ui.panel.lovelace.strategy.security.devices"
          ),
          sidebar_label: hass.localize(
            "ui.panel.lovelace.strategy.security.activity"
          ),
        },
      }),
    };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "security-view-strategy": SecurityViewStrategy;
  }
}
