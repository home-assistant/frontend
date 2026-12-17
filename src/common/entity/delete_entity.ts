import type { ConfigEntry } from "../../data/config_entries";
import { deleteConfigEntry } from "../../data/config_entries";
import type { EntityRegistryEntry } from "../../data/entity/entity_registry";
import { removeEntityRegistryEntry } from "../../data/entity/entity_registry";
import { HELPERS_CRUD } from "../../data/helpers_crud";
import type { IntegrationManifest } from "../../data/integration";
import type { Helper } from "../../panels/config/helpers/const";
import { isHelperDomain } from "../../panels/config/helpers/const";
import type { HomeAssistant, HomeAssistantApi } from "../../types";
import { isComponentLoaded } from "../config/is_component_loaded";
import { computeDomain } from "./compute_domain";

export const isDeletableEntity = (
  states: HomeAssistant["states"],
  hassConfig: HomeAssistant["config"],
  entity_id: string,
  manifests: IntegrationManifest[],
  entityRegistry: EntityRegistryEntry[],
  configEntries: ConfigEntry[],
  fetchedHelpers: Helper[]
): boolean => {
  const restored = !!states[entity_id]?.attributes.restored;
  if (restored) {
    return true;
  }

  const domain = computeDomain(entity_id);
  const entityRegEntry = entityRegistry.find((e) => e.entity_id === entity_id);
  if (isHelperDomain(domain)) {
    return !!(
      isComponentLoaded(hassConfig, domain) &&
      entityRegEntry &&
      fetchedHelpers.some((e) => e.id === entityRegEntry.unique_id)
    );
  }

  const configEntryId = entityRegEntry?.config_entry_id;
  if (!configEntryId) {
    return false;
  }
  const configEntry = configEntries.find((e) => e.entry_id === configEntryId);
  return (
    manifests.find((m) => m.domain === configEntry?.domain)
      ?.integration_type === "helper"
  );
};

export const deleteEntity = (
  api: HomeAssistantApi,
  states: HomeAssistant["states"],
  hassConfig: HomeAssistant["config"],
  entity_id: string,
  manifests: IntegrationManifest[],
  entityRegistry: EntityRegistryEntry[],
  configEntries: ConfigEntry[],
  fetchedHelpers: Helper[]
) => {
  // This function assumes the entity_id already was validated by isDeletableEntity and does not repeat all those checks.
  const domain = computeDomain(entity_id);
  const entityRegEntry = entityRegistry.find((e) => e.entity_id === entity_id);
  if (isHelperDomain(domain)) {
    if (isComponentLoaded(hassConfig, domain)) {
      if (
        entityRegEntry &&
        fetchedHelpers.some((e) => e.id === entityRegEntry.unique_id)
      ) {
        HELPERS_CRUD[domain].delete(api.callWS, entityRegEntry.unique_id);
        return;
      }
    }
    const stateObj = states[entity_id];
    if (!stateObj?.attributes.restored) {
      return;
    }
    removeEntityRegistryEntry(api.callWS, entity_id);
    return;
  }

  const configEntryId = entityRegEntry?.config_entry_id;
  const configEntry = configEntryId
    ? configEntries.find((e) => e.entry_id === configEntryId)
    : undefined;
  const isHelperEntryType = configEntry
    ? manifests.find((m) => m.domain === configEntry.domain)
        ?.integration_type === "helper"
    : false;

  if (isHelperEntryType) {
    deleteConfigEntry(api, configEntryId!);
    return;
  }

  removeEntityRegistryEntry(api.callWS, entity_id);
};
