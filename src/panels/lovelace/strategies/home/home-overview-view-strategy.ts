import { ReactiveElement } from "lit";
import { customElement } from "lit/decorators";
import { getAreasFloorHierarchy } from "../../../../common/areas/areas-floor-hierarchy";
import { isComponentLoaded } from "../../../../common/config/is_component_loaded";
import { getEntityContext } from "../../../../common/entity/context/get_entity_context";
import {
  findEntities,
  generateEntityFilter,
} from "../../../../common/entity/entity_filter";
import { floorDefaultIcon } from "../../../../components/ha-floor-icon";
import type { AreaRegistryEntry } from "../../../../data/area/area_registry";
import type { EnergyPreferences } from "../../../../data/energy";
import { getEnergyPreferences, isGridSource } from "../../../../data/energy";
import { getHomeBatteryStateOfChargeEntities } from "../../../../data/energy-battery";
import type { SecurityAlertEntityConfig } from "../../../../data/frontend";
import type { LovelaceCardConfig } from "../../../../data/lovelace/config/card";
import type {
  LovelaceSectionConfig,
  LovelaceSectionRawConfig,
  LovelaceStrategySectionConfig,
} from "../../../../data/lovelace/config/section";
import type { LovelaceViewConfig } from "../../../../data/lovelace/config/view";
import type { ShortcutItem } from "../../../../data/home_shortcuts";
import { resolveShortcutItems } from "../../../../data/home_shortcuts";
import type { HomeAssistant } from "../../../../types";
import { hasClimateEntities } from "../../../climate/strategies/climate-view-strategy";
import type {
  AreaCardConfig,
  ConditionalCardConfig,
  DiscoveredDevicesCardConfig,
  EmptyStateCardConfig,
  HeadingCardConfig,
  HomeSummaryCard,
  MarkdownCardConfig,
  RepairsCardConfig,
  ShortcutCardConfig,
  TileCardConfig,
  UpdatesCardConfig,
} from "../../cards/types";
import {
  computeFavoriteCardConfig,
  computeFavoriteCardsSize,
} from "../helpers/favorite-cards";
import { findLightEntities } from "../../../light/strategies/light-view-strategy";
import { findMaintenanceEntities } from "../../../maintenance/strategies/maintenance-view-strategy";
import {
  computeDefaultSecurityAlertVisibility,
  filterSecurityAlertEntities,
  resolveSecurityAlertSeverity,
} from "../../../security/strategies/security-alerts";
import { findSecurityEntities } from "../../../security/strategies/security-view-strategy";
import {
  LARGE_SCREEN_CONDITION,
  SMALL_SCREEN_CONDITION,
} from "../helpers/view-columns-conditions";
import type { LovelaceStrategyDependency } from "../types";
import type { CommonControlsSectionStrategyConfig } from "../usage_prediction/common-controls-section-strategy";
import { generateLovelaceSectionStrategy } from "../get-strategy";
import { HOME_SUMMARIES_FILTERS } from "./helpers/home-summaries";
import { OTHER_DEVICES_FILTERS } from "./helpers/other-devices-filters";

export interface HomeOverviewViewStrategyConfig {
  type: "home-overview";
  alert_entities?: SecurityAlertEntityConfig[];
  maintenance_hidden_entities?: string[];
  climate_hidden_entities?: string[];
  light_hidden_entities?: string[];
  security_hidden_entities?: string[];
  favorite_entities?: string[];
  home_panel?: boolean;
  hide_welcome_message?: boolean;
  hide_suggested_entities?: boolean;
  shortcuts?: ShortcutItem[];
}

const energyPreferencesPromises = new WeakMap<
  HomeAssistant["connection"],
  Promise<EnergyPreferences | undefined>
>();

export const preloadHomeEnergyPreferences = (
  config: HomeAssistant["config"],
  connection: HomeAssistant["connection"],
  callWS: HomeAssistant["callWS"]
) => {
  if (!isComponentLoaded(config, "energy")) {
    return Promise.resolve(undefined);
  }

  const existing = energyPreferencesPromises.get(connection);
  if (existing) {
    return existing;
  }

  const request = getEnergyPreferences(callWS).catch(() => undefined);
  energyPreferencesPromises.set(connection, request);
  return request;
};

const computeAreaCard = (
  areaId: string,
  hass: HomeAssistant
): AreaCardConfig => {
  const area = hass.areas[areaId] as AreaRegistryEntry | undefined;
  const path = `areas-${areaId}`;

  const sensorClasses: string[] = [];
  if (area?.temperature_entity_id) {
    sensorClasses.push("temperature");
  }

  return {
    type: "area",
    area: areaId,
    display_type: "compact",
    sensor_classes: sensorClasses,
    tap_action: {
      action: "navigate",
      navigation_path: path,
    },
    vertical: true,
    grid_options: {
      rows: 2,
      columns: 4,
    },
  };
};

@customElement("home-overview-view-strategy")
export class HomeOverviewViewStrategy extends ReactiveElement {
  static registryDependencies: readonly LovelaceStrategyDependency[] = [
    "entities",
    "devices",
    "areas",
    "floors",
    "panels",
  ];

  static shouldRegenerate(
    config: HomeOverviewViewStrategyConfig,
    oldHass: HomeAssistant,
    newHass: HomeAssistant
  ) {
    return (
      this.registryDependencies.some((key) => oldHass[key] !== newHass[key]) ||
      (config.alert_entities?.some(
        (alertEntity) =>
          resolveSecurityAlertSeverity(
            alertEntity,
            oldHass.states[alertEntity.entity]
          ) !==
          resolveSecurityAlertSeverity(
            alertEntity,
            newHass.states[alertEntity.entity]
          )
      ) ??
        false)
    );
  }

  static async generate(
    config: HomeOverviewViewStrategyConfig,
    hass: HomeAssistant
  ): Promise<LovelaceViewConfig> {
    const areas = Object.values(hass.areas);
    const floors = Object.values(hass.floors);

    const home = getAreasFloorHierarchy(floors, areas);

    const floorCount = home.floors.length + (home.areas.length ? 1 : 0);

    const maxColumns = 3;

    const allEntities = Object.keys(hass.states);

    const otherDevicesFilters = OTHER_DEVICES_FILTERS.map((filter) =>
      generateEntityFilter(
        hass.states,
        hass.entities,
        hass.devices,
        hass.areas,
        hass.floors,
        filter
      )
    );

    const primaryFilter = generateEntityFilter(
      hass.states,
      hass.entities,
      hass.devices,
      hass.areas,
      hass.floors,
      {
        entity_category: "none",
      }
    );

    // Only show the devices tile if the other devices view has content: it
    // only renders area-less primary entities that belong to a device.
    const hasOtherDevices = allEntities.some(
      (entityId) =>
        otherDevicesFilters.some((filter) => filter(entityId)) &&
        primaryFilter(entityId) &&
        !!getEntityContext(
          hass.states[entityId],
          hass.entities,
          hass.devices,
          hass.areas,
          hass.floors
        ).device
    );

    const floorsSections: LovelaceSectionConfig[] = [];
    for (const floorStructure of home.floors) {
      const floorId = floorStructure.id;
      const areaIds = floorStructure.areas;
      const floor = hass.floors[floorId];

      const cards: LovelaceCardConfig[] = [];
      for (const areaId of areaIds) {
        cards.push(computeAreaCard(areaId, hass));
      }

      if (cards.length) {
        floorsSections.push({
          type: "grid",
          column_span: maxColumns,
          cards: [
            {
              type: "heading",
              heading:
                floorCount > 1
                  ? floor.name
                  : hass.localize("ui.panel.lovelace.strategy.home.areas"),
              heading_style: "title",
              icon: floor.icon || floorDefaultIcon(floor),
            },
            ...cards,
          ],
        });
      }
    }

    if (home.areas.length > 0 || hasOtherDevices) {
      const cards: LovelaceCardConfig[] = [];
      for (const areaId of home.areas) {
        cards.push(computeAreaCard(areaId, hass));
      }

      if (hasOtherDevices) {
        cards.push({
          type: "tile",
          entity: "zone.home", // zone entity to represent unassigned area as it always exists
          vertical: true,
          name: hass.localize("ui.panel.lovelace.strategy.home.devices"),
          icon: "mdi:devices",
          hide_state: true,
          tap_action: {
            action: "navigate",
            navigation_path: "other-devices",
          },
          grid_options: {
            rows: 2,
            columns: 4,
          },
        } as TileCardConfig);
      }

      const noOtherAreas = home.areas.length === 0;
      const noFloor = home.floors.length === 0;

      // Determine heading based on floor/area configuration
      let heading: string | undefined;
      if (noFloor && noOtherAreas) {
        heading = undefined;
      } else if (noFloor) {
        heading = hass.localize("ui.panel.lovelace.strategy.home.areas");
      } else if (noOtherAreas) {
        heading = hass.localize("ui.panel.lovelace.strategy.home.devices");
      } else {
        heading = hass.localize("ui.panel.lovelace.strategy.home.other_areas");
      }

      floorsSections.push({
        type: "grid",
        column_span: maxColumns,
        cards: [
          ...(heading
            ? [
                {
                  type: "heading",
                  heading: heading,
                  heading_style: "title",
                },
              ]
            : []),
          ...cards,
        ],
      });
    }

    const favoriteEntities = (config.favorite_entities || []).filter(
      (entityId) => hass.states[entityId] !== undefined
    );
    const maxCommonControls = Math.max(
      8,
      computeFavoriteCardsSize(favoriteEntities)
    );

    const favoritesHeadingCard: HeadingCardConfig = {
      type: "heading",
      heading: hass.localize("ui.panel.lovelace.strategy.home.favorites"),
      heading_style: "title",
      visibility: [LARGE_SCREEN_CONDITION],
      grid_options: {
        rows: "auto",
      },
    };

    let favoritesSection: LovelaceSectionRawConfig | undefined;
    if (!config.hide_suggested_entities) {
      const generatedFavoritesSection = await generateLovelaceSectionStrategy(
        {
          strategy: {
            type: "common-controls",
            limit: maxCommonControls,
            include_entities: favoriteEntities,
            hide_empty: true,
            heading: favoritesHeadingCard,
          } satisfies CommonControlsSectionStrategyConfig,
          column_span: maxColumns,
        } satisfies LovelaceStrategySectionConfig,
        hass
      );
      if (!generatedFavoritesSection.disabled) {
        favoritesSection = {
          ...generatedFavoritesSection,
          column_span: maxColumns,
        };
      }
    } else if (favoriteEntities.length > 0) {
      favoritesSection = {
        type: "grid",
        column_span: maxColumns,
        cards: [
          favoritesHeadingCard,
          ...favoriteEntities.map(computeFavoriteCardConfig),
        ],
      };
    }

    const mediaPlayerFilter = HOME_SUMMARIES_FILTERS.media_players.map(
      (filter) =>
        generateEntityFilter(
          hass.states,
          hass.entities,
          hass.devices,
          hass.areas,
          hass.floors,
          filter
        )
    );

    const energyPrefs = await preloadHomeEnergyPreferences(
      hass.config,
      hass.connection,
      hass.callWS
    );
    energyPreferencesPromises.delete(hass.connection);

    const hasLights =
      hass.panels.light &&
      findLightEntities(hass, config.light_hidden_entities).length > 0;
    const hasMediaPlayers =
      findEntities(allEntities, mediaPlayerFilter).length > 0;
    const hasClimate =
      hass.panels.climate &&
      hasClimateEntities(hass, config.climate_hidden_entities);
    const hasSecurity =
      hass.panels.security &&
      findSecurityEntities(hass, config.security_hidden_entities).length > 0;
    const hasMaintenance =
      hass.panels.maintenance &&
      findMaintenanceEntities(
        hass,
        getHomeBatteryStateOfChargeEntities(energyPrefs),
        config.maintenance_hidden_entities
      ).length > 0;

    const alertEntities = config.alert_entities ?? [];
    const alertSeverityEntities = filterSecurityAlertEntities(
      alertEntities,
      hass,
      "alert"
    );
    const alertActiveConditions = alertSeverityEntities.map((alertEntity) => ({
      condition: "and" as const,
      conditions: computeDefaultSecurityAlertVisibility(alertEntity.entity),
    }));

    const weatherFilter = generateEntityFilter(
      hass.states,
      hass.entities,
      hass.devices,
      hass.areas,
      hass.floors,
      {
        domain: "weather",
        entity_category: "none",
      }
    );

    const weatherEntity = Object.keys(hass.states)
      .filter(weatherFilter)
      .sort()[0];

    const hasEnergy =
      hass.panels.energy &&
      (energyPrefs?.sources.some(
        (source) => isGridSource(source) && !!source.stat_energy_from
      ) ??
        false);

    const summaryCardBuilders: Record<
      string,
      () => LovelaceCardConfig | undefined
    > = {
      light: () =>
        hasLights
          ? ({
              type: "home-summary",
              summary: "light",
              hidden_entities: config.light_hidden_entities?.length
                ? config.light_hidden_entities
                : undefined,
              tap_action: {
                action: "navigate",
                navigation_path: "/light?historyBack=1",
              },
            } satisfies HomeSummaryCard)
          : undefined,
      climate: () =>
        hasClimate
          ? ({
              type: "home-summary",
              summary: "climate",
              hidden_entities: config.climate_hidden_entities?.length
                ? config.climate_hidden_entities
                : undefined,
              tap_action: {
                action: "navigate",
                navigation_path: "/climate?historyBack=1",
              },
            } satisfies HomeSummaryCard)
          : undefined,
      security: () => {
        if (!hasSecurity) {
          return undefined;
        }
        const card: HomeSummaryCard = {
          type: "home-summary",
          summary: "security",
          hidden_entities: config.security_hidden_entities?.length
            ? config.security_hidden_entities
            : undefined,
          tap_action: {
            action: "navigate",
            navigation_path: "/security?historyBack=1",
          },
        };
        if (alertEntities.length) {
          card.alert_entities = alertEntities;
        }
        return card;
      },
      media_players: () =>
        hasMediaPlayers
          ? ({
              type: "home-summary",
              summary: "media_players",
              tap_action: {
                action: "navigate",
                navigation_path: "media-players",
              },
            } satisfies HomeSummaryCard)
          : undefined,
      maintenance: () =>
        hasMaintenance
          ? ({
              type: "home-summary",
              summary: "maintenance",
              hidden_entities: config.maintenance_hidden_entities?.length
                ? config.maintenance_hidden_entities
                : undefined,
              tap_action: {
                action: "navigate",
                navigation_path: config.home_panel
                  ? "/maintenance?historyBack=1&backPath=/home"
                  : "/maintenance?historyBack=1",
              },
            } satisfies HomeSummaryCard)
          : undefined,
      weather: () =>
        weatherEntity
          ? ({
              type: "tile",
              entity: weatherEntity,
              name: hass.localize(
                "ui.panel.lovelace.strategy.home.summary_list.weather"
              ),
              state_content: ["temperature", "state"],
            } satisfies TileCardConfig)
          : undefined,
      energy: () =>
        hasEnergy
          ? ({
              type: "home-summary",
              summary: "energy",
              tap_action: {
                action: "navigate",
                navigation_path: config.home_panel
                  ? "/energy?historyBack=1&backPath=/home"
                  : "/energy?historyBack=1",
              },
            } satisfies HomeSummaryCard)
          : undefined,
    };

    // Build summary cards (used in both mobile section and sidebar)
    const summaryCards: LovelaceCardConfig[] = [
      // Repairs card - only visible to admins, hides when empty
      {
        type: "repairs",
        hide_empty: true,
        tap_action: {
          action: "navigate",
          navigation_path: "/config/repairs?historyBack=1",
        },
      } satisfies RepairsCardConfig,
      // Updates card - only visible to admins, hides when empty
      {
        type: "updates",
        hide_empty: true,
        tap_action: {
          action: "navigate",
          navigation_path: "/config/updates?historyBack=1",
        },
      } satisfies UpdatesCardConfig,
      // Discovered devices card - only visible to admins, hides when empty
      {
        type: "discovered-devices",
        hide_empty: true,
      } satisfies DiscoveredDevicesCardConfig,
    ];

    for (const item of resolveShortcutItems(config.shortcuts)) {
      if (item.type === "summary") {
        if (item.hidden) continue;
        const card = summaryCardBuilders[item.key]?.();
        if (card) summaryCards.push(card);
      } else {
        summaryCards.push({
          type: "shortcut",
          label: item.label,
          icon: item.icon,
          color: item.color,
          tap_action: { action: "navigate", navigation_path: item.path },
        } satisfies ShortcutCardConfig);
      }
    }

    const hasVisibleSummaryCards = summaryCards.some(
      (card) => !("hide_empty" in card && card.hide_empty)
    );

    // Build summary cards for sidebar (full width: columns 12)
    const sidebarSummaryCards = summaryCards.map((card) => ({
      ...card,
      grid_options: { columns: 12 },
    }));

    // Build summary cards for mobile section (half width: columns 6)
    const mobileSummaryCards = [
      ...summaryCards.map((card) => ({
        ...card,
        grid_options: { columns: 6 },
      })),
    ];

    const summaryHeadingCard: LovelaceCardConfig = {
      type: "heading",
      heading: hass.localize("ui.panel.lovelace.strategy.home.summaries"),
      heading_style: "title",
    };

    const alertsCard: HomeSummaryCard | undefined = alertSeverityEntities.length
      ? ({
          type: "home-summary",
          summary: "alerts",
          alert_entities: alertSeverityEntities,
          tap_action: {
            action: "navigate",
            navigation_path: "/security?historyBack=1",
          },
          visibility: [
            {
              condition: "or",
              conditions: alertActiveConditions,
            },
          ],
        } satisfies HomeSummaryCard)
      : undefined;

    const mobileAlertsSection: LovelaceSectionConfig | undefined = alertsCard
      ? {
          type: "grid",
          column_span: maxColumns,
          visibility: [SMALL_SCREEN_CONDITION],
          cards: [{ ...alertsCard, grid_options: { columns: 6 } }],
        }
      : undefined;

    // Mobile summary section (visible on small screens only)
    const mobileSummarySection: LovelaceSectionConfig | undefined =
      mobileSummaryCards.length > 0
        ? {
            type: "grid",
            column_span: maxColumns,
            visibility: [SMALL_SCREEN_CONDITION],
            cards: [summaryHeadingCard, ...mobileSummaryCards],
          }
        : undefined;

    // Sidebar section
    const sidebarSection: LovelaceSectionConfig | undefined =
      sidebarSummaryCards.length > 0 || alertsCard
        ? {
            type: "grid",
            cards: [
              {
                ...summaryHeadingCard,
                grid_options: { rows: "auto" }, // Compact style
              },
              ...(alertsCard
                ? [{ ...alertsCard, grid_options: { columns: 12 } }]
                : []),
              ...sidebarSummaryCards,
            ],
          }
        : undefined;

    const emptyStateCard = {
      type: "empty-state",
      icon: "mdi:home-assistant",
      content_only: true,
      title: hass.localize("ui.panel.lovelace.strategy.home.welcome_title"),
      content: hass.localize("ui.panel.lovelace.strategy.home.welcome_content"),
      ...(config.home_panel && hass.user?.is_admin
        ? {
            buttons: [
              {
                icon: "mdi:plus",
                text: hass.localize(
                  "ui.panel.lovelace.strategy.home.welcome_add_device"
                ),
                appearance: "filled" as const,
                variant: "brand" as const,
                tap_action: {
                  action: "fire-dom-event" as const,
                  home_panel: {
                    type: "add_integration",
                  },
                },
              },
              {
                icon: "mdi:home-edit",
                text: hass.localize(
                  "ui.panel.lovelace.strategy.home.welcome_edit_areas"
                ),
                appearance: "plain" as const,
                variant: "brand" as const,
                tap_action: {
                  action: "navigate" as const,
                  navigation_path: "/config/areas/dashboard",
                },
              },
            ],
          }
        : {}),
    } as EmptyStateCardConfig;

    // No sections, show empty state
    if (
      floorsSections.length === 0 &&
      !alertsCard &&
      !favoritesSection &&
      !hasVisibleSummaryCards
    ) {
      return {
        type: "panel",
        cards: [emptyStateCard],
      };
    }

    const emptyStateSection: LovelaceSectionConfig | undefined =
      floorsSections.length === 0 &&
      !favoritesSection &&
      !hasVisibleSummaryCards &&
      alertSeverityEntities.length
        ? {
            type: "grid",
            column_span: maxColumns,
            cards: [
              {
                type: "conditional",
                conditions: [
                  {
                    condition: "not",
                    conditions: [
                      {
                        condition: "or",
                        conditions: alertActiveConditions,
                      },
                    ],
                  },
                ],
                card: emptyStateCard,
              } satisfies ConditionalCardConfig,
            ],
          }
        : undefined;

    const sections = (
      [
        emptyStateSection,
        mobileAlertsSection,
        favoritesSection,
        mobileSummarySection,
        ...floorsSections,
      ] satisfies (LovelaceSectionRawConfig | undefined)[]
    ).filter(Boolean) as LovelaceSectionRawConfig[];

    return {
      type: "sections",
      max_columns: maxColumns,
      sections: sections,
      ...(!config.hide_welcome_message && {
        header: {
          layout: "responsive",
          card: {
            type: "markdown",
            text_only: true,
            content: `## ${hass.localize("ui.panel.lovelace.strategy.home.welcome_user", { user: "{{ user }}" })}`,
          } satisfies MarkdownCardConfig,
        },
      }),
      ...(sidebarSection && {
        sidebar: {
          sections: [sidebarSection],
          visibility: [LARGE_SCREEN_CONDITION],
        },
      }),
    };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "home-overview-view-strategy": HomeOverviewViewStrategy;
  }
}
