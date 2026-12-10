import { fireEvent } from "../../common/dom/fire_event";
import type { ConfigEntry, SubEntry } from "../../data/config_entries";
import { getConfigEntry, getSubEntries } from "../../data/config_entries";
import { getExtendedEntityRegistryEntry } from "../../data/entity/entity_registry";
import { fetchIntegrationManifest } from "../../data/integration";
import type { HomeAssistant, HomeAssistantApi } from "../../types";
import { showOptionsFlowDialog } from "./show-dialog-options-flow";
import { showSubConfigFlowDialog } from "./show-dialog-sub-config-flow";

export interface EntityConfigFlow {
  entry: ConfigEntry;
  subEntry?: SubEntry;
}

export const fetchEntityConfigFlow = async (
  api: HomeAssistantApi,
  entities: HomeAssistant["entities"] | undefined,
  entityId: string
): Promise<EntityConfigFlow | undefined> => {
  if (!entities || !(entityId in entities)) {
    return undefined;
  }
  const regEntry = await getExtendedEntityRegistryEntry(api.callWS, entityId);
  if (!regEntry.config_entry_id) {
    return undefined;
  }
  const { config_entry: entry } = await getConfigEntry(
    api.callWS,
    regEntry.config_entry_id
  );
  if (regEntry.config_subentry_id) {
    const subEntry = (await getSubEntries(api.callWS, entry.entry_id)).find(
      (sub) => sub.subentry_id === regEntry.config_subentry_id
    );
    if (
      subEntry &&
      entry.supported_subentry_types[subEntry.subentry_type]
        ?.supports_reconfigure
    ) {
      return { entry, subEntry };
    }
  }
  return entry.supports_options ? { entry } : undefined;
};

// Open the settings of the integration that provides the entity. An entity
// without such settings opens its more info dialog.
export const showEntityConfigFlowOrMoreInfo = async (
  element: HTMLElement,
  hass: HomeAssistant,
  entityId: string
) => {
  let configFlow: EntityConfigFlow | undefined;
  try {
    configFlow = await fetchEntityConfigFlow(hass, hass.entities, entityId);
  } catch (_err) {
    configFlow = undefined;
  }
  if (configFlow) {
    showEntityConfigFlow(element, hass, configFlow);
    return;
  }
  fireEvent(element, "hass-more-info", { entityId });
};

export const showEntityConfigFlow = async (
  element: HTMLElement,
  api: HomeAssistantApi,
  { entry, subEntry }: EntityConfigFlow
) => {
  if (subEntry) {
    showSubConfigFlowDialog(element, entry, subEntry.subentry_type, {
      startFlowHandler: entry.entry_id,
      subEntryId: subEntry.subentry_id,
    });
    return;
  }
  showOptionsFlowDialog(element, entry, {
    manifest: await fetchIntegrationManifest(api, entry.domain),
  });
};
