import memoizeOne from "memoize-one";
import type { HomeAssistant } from "../../types";
import { ensureArray } from "../array/ensure-array";
import { computeDomain } from "./compute_domain";
import { getEntityContext } from "./context/get_entity_context";
import type { EntityStatesLookup } from "./entity_state_lookup";
import { entityStateIds, getEntityState } from "./entity_state_lookup";
import { getEntityIds } from "./get_entity_ids";

type EntityCategory = "none" | "config" | "diagnostic";

export interface EntityFilter {
  domain?: string | string[];
  device_class?: string | string[];
  device?: string | null | (string | null)[];
  area?: string | null | (string | null)[];
  floor?: string | null | (string | null)[];
  label?: string | string[];
  entity_category?: EntityCategory | EntityCategory[];
  hidden_platform?: string | string[];
  hidden_domains?: string | string[];
}

export type EntityFilterFunc = (entityId: string) => boolean;

export type EntityFilterSources = Pick<
  HomeAssistant,
  "entities" | "devices" | "areas" | "floors"
> & { states: EntityStatesLookup };

const normalizeFilterArray = <T>(
  value: T | null | T[] | (T | null)[] | undefined
): Set<T | null> | undefined => {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return new Set([null]);
  }
  return new Set(ensureArray(value));
};

export const generateEntityFilter = (
  states: EntityStatesLookup,
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"],
  areas: HomeAssistant["areas"],
  floors: HomeAssistant["floors"],
  filter: EntityFilter
): EntityFilterFunc => {
  const domains = filter.domain
    ? new Set(ensureArray(filter.domain))
    : undefined;
  const hiddenDomains = filter.hidden_domains
    ? new Set(ensureArray(filter.hidden_domains))
    : undefined;
  const deviceClasses = filter.device_class
    ? new Set(ensureArray(filter.device_class))
    : undefined;
  const floorIds = normalizeFilterArray(filter.floor);
  const areaIds = normalizeFilterArray(filter.area);
  const deviceIds = normalizeFilterArray(filter.device);
  const entityCategories = filter.entity_category
    ? new Set(ensureArray(filter.entity_category))
    : undefined;
  const labels = filter.label ? new Set(ensureArray(filter.label)) : undefined;
  const hiddenPlatforms = filter.hidden_platform
    ? new Set(ensureArray(filter.hidden_platform))
    : undefined;

  return (entityId: string) => {
    const stateObj = getEntityState(states, entityId);
    if (!stateObj) {
      return false;
    }
    if (domains || hiddenDomains) {
      const domain = computeDomain(entityId);
      if (domains && !domains.has(domain)) {
        return false;
      }
      if (hiddenDomains && hiddenDomains.has(domain)) {
        return false;
      }
    }

    if (deviceClasses) {
      const dc = stateObj.attributes.device_class || "none";
      if (!deviceClasses.has(dc)) {
        return false;
      }
    }

    const { area, floor, device, entity } = getEntityContext(
      stateObj,
      entities,
      devices,
      areas,
      floors
    );

    if (entity && entity.hidden) {
      return false;
    }

    if (floorIds) {
      const floorId = floor?.floor_id ?? null;
      if (!floorIds.has(floorId)) {
        return false;
      }
    }
    if (areaIds) {
      const areaId = area?.area_id ?? null;
      if (!areaIds.has(areaId)) {
        return false;
      }
    }
    if (deviceIds) {
      const deviceId = device?.id ?? null;
      if (!deviceIds.has(deviceId)) {
        return false;
      }
    }
    if (labels) {
      if (!entity) {
        return false;
      }
      if (!entity.labels.some((label) => labels.has(label))) {
        return false;
      }
    }
    if (entityCategories) {
      const category = entity?.entity_category || "none";
      if (!entityCategories.has(category)) {
        return false;
      }
    }
    if (hiddenPlatforms) {
      if (!entity) {
        return false;
      }
      if (entity.platform && hiddenPlatforms.has(entity.platform)) {
        return false;
      }
    }

    return true;
  };
};

export const findEntities = (
  entities: string[],
  filters: EntityFilterFunc[]
): string[] => {
  const seen = new Set<string>();
  const results: string[] = [];

  for (const filter of filters) {
    for (const entity of entities) {
      if (filter(entity) && !seen.has(entity)) {
        seen.add(entity);
        results.push(entity);
      }
    }
  }

  return results;
};

export const excludeEntities = (
  entityIds: string[],
  excludedEntityIds?: string[]
): string[] => {
  if (!excludedEntityIds?.length) {
    return entityIds;
  }
  const excluded = new Set(excludedEntityIds);
  return entityIds.filter((entityId) => !excluded.has(entityId));
};

export const findFilteredEntities = (
  sources: EntityFilterSources,
  filters: EntityFilter[],
  excludedEntityIds?: string[]
): string[] => {
  const filterFuncs = filters.map((filter) =>
    generateEntityFilter(
      sources.states,
      sources.entities,
      sources.devices,
      sources.areas,
      sources.floors,
      filter
    )
  );
  return excludeEntities(
    findEntities([...entityStateIds(sources.states)], filterFuncs),
    excludedEntityIds
  );
};

export type EntityFinder = (
  states: HomeAssistant["states"],
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"],
  areas: HomeAssistant["areas"],
  floors: HomeAssistant["floors"]
) => string[];

/**
 * Finds the same entities as `findFilteredEntities`, for repeated calls.
 * Of a state, the filters only read its device class, so everything else is
 * matched again only when the entity ids or the registries change.
 */
export const createEntityFinder = (filters: EntityFilter[]): EntityFinder => {
  const registryFilters = filters.map(
    ({ device_class: _deviceClass, ...filter }) => filter
  );
  const deviceClasses = filters.map((filter) =>
    filter.device_class ? new Set(ensureArray(filter.device_class)) : undefined
  );
  let candidatesKey: unknown[] = [];
  let candidates: string[][] = [];

  return memoizeOne<EntityFinder>(
    (states, entities, devices, areas, floors) => {
      const entityIds = getEntityIds(states);
      const key = [entityIds, entities, devices, areas, floors];
      if (key.some((value, i) => value !== candidatesKey[i])) {
        candidatesKey = key;
        candidates = registryFilters.map((filter) =>
          entityIds.filter(
            generateEntityFilter(
              states,
              entities,
              devices,
              areas,
              floors,
              filter
            )
          )
        );
      }

      const seen = new Set<string>();
      const results: string[] = [];
      candidates.forEach((candidateIds, i) => {
        const classes = deviceClasses[i];
        for (const entityId of candidateIds) {
          if (
            !seen.has(entityId) &&
            (!classes ||
              classes.has(states[entityId].attributes.device_class || "none"))
          ) {
            seen.add(entityId);
            results.push(entityId);
          }
        }
      });
      return results;
    }
  );
};
