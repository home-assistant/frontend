import { navigate } from "../../../../common/navigate";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import type { BackupConfig } from "../../../../data/backup";
import { showConfirmationDialog } from "../../../../dialogs/generic/show-dialog-box";

/**
 * Check that the automatic backup settings have a location to store the backup.
 * If they don't, offer to go to the settings to select one.
 */
export const confirmBackupLocation = async (
  element: HTMLElement,
  localize: LocalizeFunc,
  config: BackupConfig
): Promise<boolean> => {
  if (config.create_backup.agent_ids.length) {
    return true;
  }

  const selectLocation = await showConfirmationDialog(element, {
    title: localize("ui.panel.config.backup.settings.locations.no_location"),
    text: localize(
      "ui.panel.config.backup.settings.locations.no_location_description"
    ),
    confirmText: localize(
      "ui.panel.config.backup.settings.locations.select_location"
    ),
  });

  if (selectLocation) {
    navigate("/config/backup/settings#locations");
  }
  return false;
};
