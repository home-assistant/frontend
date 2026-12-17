import { mdiKey } from "@mdi/js";
import { getConfigEntries } from "../../../../../../data/config_entries";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import { fetchESPHomeEncryptionKey } from "../../../../../../data/esphome";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import type { HomeAssistantApi } from "../../../../../../types";
import { showESPHomeEncryptionKeyDialog } from "../../../../integrations/integration-panels/esphome/show-dialog-esphome-encryption-key";
import type { DeviceAction } from "../../../ha-config-device-page";

export const getESPHomeDeviceActions = async (
  el: HTMLElement,
  api: HomeAssistantApi,
  localize: LocalizeFunc,
  device: DeviceRegistryEntry
): Promise<DeviceAction[]> => {
  const actions: DeviceAction[] = [];

  const configEntries = await getConfigEntries(api, {
    domain: "esphome",
  });

  const configEntry = configEntries.find((entry) =>
    device.config_entries.includes(entry.entry_id)
  );

  if (!configEntry) {
    return [];
  }

  const entryId = configEntry.entry_id;

  try {
    const { encryption_key: encryptionKey } = await fetchESPHomeEncryptionKey(
      api.callWS,
      entryId
    );

    if (encryptionKey) {
      actions.push({
        label: localize("ui.panel.config.devices.esphome.show_encryption_key"),
        icon: mdiKey,
        action: () =>
          showESPHomeEncryptionKeyDialog(el, {
            entry_id: entryId,
            encryption_key: encryptionKey,
          }),
      });
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("Failed to fetch ESPHome encryption key:", err);
  }

  return actions;
};
