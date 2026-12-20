import {
  mdiAccountKey,
  mdiChatQuestion,
  mdiCog,
  mdiDelete,
  mdiDeleteForever,
  mdiHospitalBox,
  mdiInformationOutline,
  mdiPlus,
  mdiRefresh,
  mdiUpload,
} from "@mdi/js";
import type { Connection } from "home-assistant-js-websocket";
import { getConfigEntries } from "../../../../../../data/config_entries";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import {
  fetchZwaveIsAnyOTAFirmwareUpdateInProgress,
  fetchZwaveIsNodeFirmwareUpdateInProgress,
  fetchZwaveNetworkStatus,
  fetchZwaveNodeStatus,
  fetchZwaveProvisioningEntries,
  unprovisionZwaveSmartStartNode,
} from "../../../../../../data/zwave_js";
import { showConfirmationDialog } from "../../../../../../dialogs/generic/show-dialog-box";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import type { HomeAssistant, HomeAssistantApi } from "../../../../../../types";
import { showZwaveCredentialManageDialog } from "../../../../integrations/integration-panels/zwave_js/show-dialog-zwave_js-credential-manage";
import { showZWaveJSAddNodeDialog } from "../../../../integrations/integration-panels/zwave_js/add-node/show-dialog-zwave_js-add-node";
import { showZWaveJSHardResetControllerDialog } from "../../../../integrations/integration-panels/zwave_js/show-dialog-zwave_js-hard-reset-controller";
import { showZWaveJSNodeStatisticsDialog } from "../../../../integrations/integration-panels/zwave_js/show-dialog-zwave_js-node-statistics";
import { showZWaveJSRebuildNodeRoutesDialog } from "../../../../integrations/integration-panels/zwave_js/show-dialog-zwave_js-rebuild-node-routes";
import { showZWaveJSRefreshNodeValuesDialog } from "../../../../integrations/integration-panels/zwave_js/show-dialog-zwave_js-refresh-node-values";
import { showZWaveJSReinterviewNodeDialog } from "../../../../integrations/integration-panels/zwave_js/show-dialog-zwave_js-reinterview-node";
import { showZWaveJSRemoveNodeDialog } from "../../../../integrations/integration-panels/zwave_js/show-dialog-zwave_js-remove-node";
import { showZWaveJSUpdateFirmwareNodeDialog } from "../../../../integrations/integration-panels/zwave_js/show-dialog-zwave_js-update-firmware-node";
import type { DeviceAction } from "../../../ha-config-device-page";

export const getZwaveDeviceActions = async (
  el: HTMLElement,
  api: HomeAssistantApi,
  connection: Connection,
  localize: LocalizeFunc,
  entities: HomeAssistant["entities"],
  device: DeviceRegistryEntry
): Promise<DeviceAction[]> => {
  const configEntries = await getConfigEntries(api, {
    domain: "zwave_js",
  });

  const configEntry = configEntries.find((entry) =>
    device.config_entries.includes(entry.entry_id)
  );

  if (!configEntry) {
    return [];
  }

  const entryId = configEntry.entry_id;

  const provisioningEntries = await fetchZwaveProvisioningEntries(
    api.callWS,
    entryId
  );
  const provisioningEntry = provisioningEntries.find(
    (entry) => entry.device_id === device.id
  );
  if (provisioningEntry && !provisioningEntry.nodeId) {
    return [
      {
        label: localize("ui.common.remove"),
        classes: "warning",
        icon: mdiDelete,
        action: async () => {
          const confirm = await showConfirmationDialog(el, {
            title: localize(
              "ui.panel.config.zwave_js.provisioned.confirm_unprovision_title"
            ),
            text: localize(
              "ui.panel.config.zwave_js.provisioned.confirm_unprovision_text",
              { name: device.name_by_user || device.name }
            ),
            confirmText: localize("ui.common.remove"),
            destructive: true,
          });

          if (confirm) {
            await unprovisionZwaveSmartStartNode(
              api.callWS,
              entryId,
              provisioningEntry.dsk
            );
          }
        },
      },
    ];
  }
  const nodeStatus = await fetchZwaveNodeStatus(api.callWS, device.id);

  if (!nodeStatus) {
    return [];
  }

  const actions: DeviceAction[] = [
    {
      label: localize("ui.panel.config.zwave_js.device_info.device_config"),
      icon: mdiCog,
      href: `/config/zwave_js/node_config/${device.id}?config_entry=${entryId}`,
    },
  ];

  if (!nodeStatus.is_controller_node) {
    actions.push(
      {
        label: localize(
          "ui.panel.config.zwave_js.device_info.reinterview_device"
        ),
        icon: mdiChatQuestion,
        action: () =>
          showZWaveJSReinterviewNodeDialog(el, {
            device_id: device.id,
          }),
      },
      {
        label: localize("ui.panel.config.zwave_js.device_info.refresh_values"),
        icon: mdiRefresh,
        action: () =>
          showZWaveJSRefreshNodeValuesDialog(el, {
            device,
          }),
      },
      {
        label: localize("ui.panel.config.zwave_js.device_info.rebuild_routes"),
        icon: mdiHospitalBox,
        action: () =>
          showZWaveJSRebuildNodeRoutesDialog(el, {
            device,
          }),
      },
      {
        label: localize("ui.panel.config.zwave_js.device_info.node_statistics"),
        icon: mdiInformationOutline,
        action: () =>
          showZWaveJSNodeStatisticsDialog(el, {
            device,
          }),
      },
      {
        label: localize("ui.common.remove"),
        classes: "warning",
        icon: mdiDelete,
        action: () =>
          showZWaveJSRemoveNodeDialog(el, {
            deviceId: device.id,
            entryId,
          }),
      }
    );
  }

  // Check if this device has a lock entity and show credential management.
  // Capability/support gating happens inside the dialog.
  if (!nodeStatus.is_controller_node) {
    const lockEntity = Object.values(entities).find(
      (entity) =>
        entity.device_id === device.id && entity.entity_id.startsWith("lock.")
    );
    if (lockEntity) {
      actions.push({
        label: localize("ui.panel.config.zwave_js.credentials.manage"),
        icon: mdiAccountKey,
        action: () =>
          showZwaveCredentialManageDialog(el, {
            entity_id: lockEntity.entity_id,
          }),
      });
    }
  }

  if (!(
    nodeStatus.ready &&
    (nodeStatus.is_controller_node || nodeStatus.has_firmware_update_cc)
  )) {
    return actions;
  }

  const [isAnyFirmwareUpdateInProgress, isNodeFirmwareUpdateInProgress] =
    await Promise.all([
      fetchZwaveIsAnyOTAFirmwareUpdateInProgress(api.callWS, entryId),
      fetchZwaveIsNodeFirmwareUpdateInProgress(api.callWS, device.id),
    ]);

  if (!isAnyFirmwareUpdateInProgress || isNodeFirmwareUpdateInProgress) {
    actions.push({
      label: localize("ui.panel.config.zwave_js.device_info.update_firmware"),
      icon: mdiUpload,
      action: async () => {
        if (
          isNodeFirmwareUpdateInProgress ||
          (await fetchZwaveIsNodeFirmwareUpdateInProgress(
            api.callWS,
            device.id
          )) ||
          (await showConfirmationDialog(el, {
            text: localize(
              `ui.panel.config.zwave_js.update_firmware.${
                nodeStatus.is_controller_node ? "warning_controller" : "warning"
              }`
            ),
            dismissText: localize("ui.common.no"),
            confirmText: localize("ui.common.yes"),
          }))
        ) {
          showZWaveJSUpdateFirmwareNodeDialog(el, {
            device,
          });
        }
      },
    });
  }

  if (nodeStatus.is_controller_node) {
    const networkStatus = await fetchZwaveNetworkStatus(connection, {
      entry_id: entryId,
    });
    actions.unshift({
      label: localize("ui.panel.config.zwave_js.common.add_node"),
      icon: mdiPlus,
      action: async () => {
        showZWaveJSAddNodeDialog(el, {
          entry_id: entryId,
          longRangeSupported:
            networkStatus.controller?.supports_long_range ?? undefined,
        });
      },
    });
    actions.push({
      label: localize(
        "ui.panel.config.zwave_js.device_info.hard_reset_controller"
      ),
      icon: mdiDeleteForever,
      action: async () => {
        showZWaveJSHardResetControllerDialog(el, {
          entryId,
        });
      },
    });
  }

  return actions;
};
