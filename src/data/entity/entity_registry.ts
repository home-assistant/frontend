import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import { createCollection } from "home-assistant-js-websocket";
import type { Store } from "home-assistant-js-websocket/dist/store";
import memoizeOne from "memoize-one";
import { computeDomain } from "../../common/entity/compute_domain";
import { caseInsensitiveStringCompare } from "../../common/string/compare";
import { debounce } from "../../common/util/debounce";
import type { HomeAssistant, HomeAssistantApi } from "../../types";
import type { LightColor } from "../light";
import type { NextNamePart, RegistryEntry } from "../registry";
import type { Segment } from "../vacuum";

export type EntityCategory = "config" | "diagnostic";

export interface EntityRegistryDisplayEntry {
  entity_id: string;
  name?: string;
  icon?: string;
  device_id?: string;
  area_id?: string;
  next_name_part?: NextNamePart;
  labels: string[];
  hidden?: boolean;
  entity_category?: EntityCategory;
  translation_key?: string;
  platform?: string;
  display_precision?: number;
  has_entity_name?: boolean;
}

export interface EntityRegistryDisplayEntryResponse {
  entities: {
    ei: string;
    di?: string;
    ai?: string;
    np?: NextNamePart;
    lb: string[];
    ec?: number;
    en?: string;
    ic?: string;
    pl: string;
    tk?: string;
    hb?: boolean;
    dp?: number;
    hn?: boolean;
  }[];
  entity_categories: Record<number, EntityCategory>;
}

export interface EntityRegistryEntry extends RegistryEntry {
  id: string;
  entity_id: string;
  name: string | null;
  icon: string | null;
  platform: string;
  config_entry_id: string | null;
  config_subentry_id: string | null;
  device_id: string | null;
  area_id: string | null;
  next_name_part?: NextNamePart | null;
  labels: string[];
  disabled_by: "user" | "device" | "integration" | "config_entry" | null;
  hidden_by: "integration" | "user" | null;
  entity_category: EntityCategory | null;
  has_entity_name: boolean;
  original_name?: string;
  unique_id: string;
  translation_key?: string;
  options: EntityRegistryOptions | null;
  categories: Record<string, string>;
}

export interface ExtEntityRegistryEntry extends EntityRegistryEntry {
  capabilities: Record<string, unknown> | null;
  original_icon?: string;
  device_class?: string;
  original_device_class?: string;
  aliases: (string | null)[];
}

export interface UpdateEntityRegistryEntryResult {
  entity_entry: ExtEntityRegistryEntry;
  reload_delay?: number;
  require_restart?: boolean;
}

export interface SensorEntityOptions {
  display_precision?: number | null;
  suggested_display_precision?: number | null;
  unit_of_measurement?: string | null;
}

export interface LightEntityOptions {
  favorite_colors?: LightColor[];
}

export interface ValveEntityOptions {
  favorite_positions?: number[];
}

export interface TimerEntityOptions {
  presets?: number[];
}

export type FavoriteOption =
  | "favorite_colors"
  | "favorite_positions"
  | "favorite_tilt_positions"
  | "presets";

export type FavoritesDomain = "light" | "cover" | "valve" | "timer";

export type FavoriteOptionValue = LightColor[] | number[];

export const DOMAINS_WITH_FAVORITES: FavoritesDomain[] = [
  "light",
  "cover",
  "valve",
  "timer",
];

export const isFavoritesDomain = (domain: string): domain is FavoritesDomain =>
  DOMAINS_WITH_FAVORITES.includes(domain as FavoritesDomain);

export const shouldShowFavoriteOptions = (
  values?: FavoriteOptionValue | null
): boolean => values == null || values.length > 0;

export const hasCustomFavoriteOptionValues = (
  values?: FavoriteOptionValue | null
): boolean => values != null;

export interface CoverEntityOptions {
  favorite_positions?: number[];
  favorite_tilt_positions?: number[];
}

export interface NumberEntityOptions {
  unit_of_measurement?: string | null;
}

export interface LockEntityOptions {
  default_code?: string | null;
}

export interface AlarmControlPanelEntityOptions {
  default_code?: string | null;
}

export interface CalendarEntityOptions {
  color?: string | null;
}

export interface WeatherEntityOptions {
  precipitation_unit?: string | null;
  pressure_unit?: string | null;
  temperature_unit?: string | null;
  visibility_unit?: string | null;
  wind_speed_unit?: string | null;
}

export interface SwitchAsXEntityOptions {
  entity_id: string;
  invert: boolean;
}

export interface VacuumEntityOptions {
  area_mapping?: Record<string, string[]>;
  last_seen_segments?: Segment[];
}

export interface DeviceTrackerEntityOptions {
  associated_zone?: string | null;
}

export interface EntityRegistryOptions {
  number?: NumberEntityOptions;
  sensor?: SensorEntityOptions;
  alarm_control_panel?: AlarmControlPanelEntityOptions;
  calendar?: CalendarEntityOptions;
  lock?: LockEntityOptions;
  weather?: WeatherEntityOptions;
  light?: LightEntityOptions;
  cover?: CoverEntityOptions;
  valve?: ValveEntityOptions;
  timer?: TimerEntityOptions;
  vacuum?: VacuumEntityOptions;
  device_tracker?: DeviceTrackerEntityOptions;
  switch_as_x?: SwitchAsXEntityOptions;
  conversation?: Record<string, unknown>;
  "cloud.alexa"?: Record<string, unknown>;
  "cloud.google_assistant"?: Record<string, unknown>;
}

export interface EntityRegistryEntryUpdateParams {
  name?: string | null;
  icon?: string | null;
  device_class?: string | null;
  area_id?: string | null;
  disabled_by?: string | null;
  hidden_by?: string | null;
  new_entity_id?: string;
  options_domain?: string;
  options?:
    | SensorEntityOptions
    | NumberEntityOptions
    | LockEntityOptions
    | AlarmControlPanelEntityOptions
    | CalendarEntityOptions
    | WeatherEntityOptions
    | LightEntityOptions
    | CoverEntityOptions
    | ValveEntityOptions
    | TimerEntityOptions
    | VacuumEntityOptions
    | DeviceTrackerEntityOptions;
  aliases?: (string | null)[];
  labels?: string[];
  categories?: Record<string, string | null>;
}

const batteryPriorities = ["sensor", "binary_sensor"];
export const findBatteryEntity = <T extends { entity_id: string }>(
  states: HomeAssistant["states"],
  entities: T[]
): T | undefined => {
  const batteryEntities = entities
    .filter((entity) => {
      const state = states[entity.entity_id];
      return (
        state &&
        state.attributes.device_class === "battery" &&
        batteryPriorities.includes(computeDomain(entity.entity_id))
      );
    })
    .sort(
      (a, b) =>
        batteryPriorities.indexOf(computeDomain(a.entity_id)) -
        batteryPriorities.indexOf(computeDomain(b.entity_id))
    );
  if (batteryEntities.length > 0) {
    return batteryEntities[0];
  }

  return undefined;
};

export const findBatteryChargingEntity = <T extends { entity_id: string }>(
  states: HomeAssistant["states"],
  entities: T[]
): T | undefined =>
  entities.find((entity) => {
    const state = states[entity.entity_id];
    return state && state.attributes.device_class === "battery_charging";
  });

export const computeEntityRegistryName = (
  hass: HomeAssistant,
  entry: EntityRegistryEntry
): string | null => {
  const state = hass.states[entry.entity_id];
  if (state) {
    return hass.formatEntityName(state);
  }
  return entry.name || entry.original_name || entry.entity_id;
};

export const getExtendedEntityRegistryEntry = (
  callWS: HomeAssistant["callWS"],
  entityId: string
): Promise<ExtEntityRegistryEntry> =>
  callWS({
    type: "config/entity_registry/get",
    entity_id: entityId,
  });

export const getExtendedEntityRegistryEntries = (
  hass: HomeAssistant,
  entityIds: string[]
): Promise<Record<string, ExtEntityRegistryEntry | null>> =>
  hass.callWS({
    type: "config/entity_registry/get_entries",
    entity_ids: entityIds,
  });

export const updateEntityRegistryEntry = (
  callWS: HomeAssistantApi["callWS"],
  entityId: string,
  updates: Partial<EntityRegistryEntryUpdateParams>
): Promise<UpdateEntityRegistryEntryResult> =>
  callWS({
    type: "config/entity_registry/update",
    entity_id: entityId,
    ...updates,
  });

export const removeEntityRegistryEntry = (
  hass: HomeAssistant,
  entityId: string
): Promise<void> =>
  hass.callWS({
    type: "config/entity_registry/remove",
    entity_id: entityId,
  });

export const fetchEntityRegistry = (conn: Connection) =>
  conn.sendMessagePromise<EntityRegistryEntry[]>({
    type: "config/entity_registry/list",
  });

export const fetchEntityRegistryDisplay = (conn: Connection) =>
  conn.sendMessagePromise<EntityRegistryDisplayEntryResponse>({
    type: "config/entity_registry/list_for_display",
  });

const subscribeEntityRegistryUpdates = (
  conn: Connection,
  store: Store<EntityRegistryEntry[]>
) =>
  conn.subscribeEvents(
    debounce(
      () =>
        fetchEntityRegistry(conn).then((entities) =>
          store.setState(entities, true)
        ),
      500,
      true
    ),
    "entity_registry_updated"
  );

export const subscribeEntityRegistry = (
  conn: Connection,
  onChange: (entities: EntityRegistryEntry[]) => void
) =>
  createCollection<EntityRegistryEntry[]>(
    "_entityRegistry",
    fetchEntityRegistry,
    subscribeEntityRegistryUpdates,
    conn,
    onChange
  );

// The parts of core's `entity_registry_updated` event data read here.
interface EntityRegistryUpdatedEvent {
  data: { entity_id: string; old_entity_id?: string };
}

/**
 * Follows the registry entries of a few entities without loading the whole
 * registry: fetches them, then again only when an update concerns one of
 * them. An entity missing from the registry is `null`.
 */
export const subscribeEntityRegistryEntries = (
  conn: Connection,
  entityIds: string[],
  onChange: (entries: Record<string, ExtEntityRegistryEntry | null>) => void
): UnsubscribeFunc => {
  let active = true;
  const refresh = () =>
    conn
      .sendMessagePromise<Record<string, ExtEntityRegistryEntry | null>>({
        type: "config/entity_registry/get_entries",
        entity_ids: entityIds,
      })
      .then(
        (entries) => {
          if (active) {
            onChange(entries);
          }
        },
        () => {
          // A lost connection fetches again on "ready". Any other error, such
          // as an invalid entity ID, reads as no entries.
          if (active && conn.connected) {
            onChange(Object.fromEntries(entityIds.map((id) => [id, null])));
          }
        }
      );
  const debouncedRefresh = debounce(refresh, 500, true);
  const unsubEvents = conn.subscribeEvents<EntityRegistryUpdatedEvent>(
    ({ data }) => {
      if (
        entityIds.includes(data.entity_id) ||
        (data.old_entity_id && entityIds.includes(data.old_entity_id))
      ) {
        debouncedRefresh();
      }
    },
    "entity_registry_updated"
  );
  conn.addEventListener("ready", refresh);
  refresh();
  return () => {
    active = false;
    debouncedRefresh.cancel();
    conn.removeEventListener("ready", refresh);
    unsubEvents.then((unsub) => unsub());
  };
};

// Map colors come from the order of these entries, disabled ones included
const MAP_DOMAINS = ["zone", "person", "device_tracker"];

const fetchMapEntityRegistry = (conn: Connection) =>
  conn.sendMessagePromise<EntityRegistryEntry[]>({
    type: "config/entity_registry/list",
    include: { domains: MAP_DOMAINS },
  });

/** The registry entries of zones, persons and device trackers, for map colors */
export const subscribeMapEntityRegistry = (
  conn: Connection,
  onChange: (entities: EntityRegistryEntry[]) => void
) =>
  createCollection<EntityRegistryEntry[]>(
    "_mapEntityRegistry",
    fetchMapEntityRegistry,
    (conn2, store) => {
      const refetch = debounce(
        () =>
          fetchMapEntityRegistry(conn2).then((entities) =>
            store.setState(entities, true)
          ),
        500,
        true
      );
      // A rename keeps the domain, so the entity ID tells if the list changed
      return conn2.subscribeEvents<EntityRegistryUpdatedEvent>((ev) => {
        if (MAP_DOMAINS.includes(computeDomain(ev.data.entity_id))) {
          refetch();
        }
      }, "entity_registry_updated");
    },
    conn,
    onChange
  );

export const sortEntityRegistryByName = (
  entries: EntityRegistryEntry[],
  language: string
) =>
  entries.sort((entry1, entry2) =>
    caseInsensitiveStringCompare(entry1.name || "", entry2.name || "", language)
  );

export const entityRegistryByEntityId = memoizeOne(
  (entries: EntityRegistryEntry[]) => {
    const entities: Record<string, EntityRegistryEntry> = {};
    for (const entity of entries) {
      entities[entity.entity_id] = entity;
    }
    return entities;
  }
);

export const entityRegistryById = memoizeOne(
  (entries: EntityRegistryEntry[]) => {
    const entities: Record<string, EntityRegistryEntry> = {};
    for (const entity of entries) {
      entities[entity.id] = entity;
    }
    return entities;
  }
);

export const getEntityPlatformLookup = (
  entities: EntityRegistryEntry[]
): Record<string, string> => {
  const entityLookup = {};
  for (const confEnt of entities) {
    if (!confEnt.platform) {
      continue;
    }
    entityLookup[confEnt.entity_id] = confEnt.platform;
  }
  return entityLookup;
};

export interface AutomaticEntityIdOverrides {
  name?: string | null;
  area_id?: string | null;
}

export const getAutomaticEntityIds = (
  callWS: HomeAssistantApi["callWS"],
  entity_ids: string[],
  overrides?: Record<string, AutomaticEntityIdOverrides>
) =>
  callWS<Record<string, string | null>>({
    type: "config/entity_registry/get_automatic_entity_ids",
    entity_ids,
    ...(overrides && { overrides }),
  });

/**
 * Set the area of entities and regenerate their entity IDs, which can include
 * the area. Returns the entity ID of each entity after the change.
 */
export const updateEntitiesArea = async (
  callWS: HomeAssistantApi["callWS"],
  entityIds: string[],
  areaId: string
): Promise<Record<string, string>> => {
  await Promise.all(
    entityIds.map((entityId) =>
      updateEntityRegistryEntry(callWS, entityId, { area_id: areaId })
    )
  );
  const newEntityIds = await getAutomaticEntityIds(callWS, entityIds);
  const result: Record<string, string> = {};
  for (const entityId of entityIds) {
    const newEntityId = newEntityIds[entityId];
    if (newEntityId) {
      // eslint-disable-next-line no-await-in-loop
      await updateEntityRegistryEntry(callWS, entityId, {
        new_entity_id: newEntityId,
      });
    }
    result[entityId] = newEntityId || entityId;
  }
  return result;
};
