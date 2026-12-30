import {
  mdiCogRefresh,
  mdiDelete,
  mdiFamilyTree,
  mdiGroup,
  mdiPlus,
} from "@mdi/js";
import { goBack, navigate } from "../../../../../../common/navigate";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import { fetchZHADevice, ZHADeviceType } from "../../../../../../data/zha";
import { showConfirmationDialog } from "../../../../../../dialogs/generic/show-dialog-box";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import type { HomeAssistantApi } from "../../../../../../types";
import { showZHAReconfigureDeviceDialog } from "../../../../integrations/integration-panels/zha/show-dialog-zha-reconfigure-device";
import type { DeviceAction } from "../../../ha-config-device-page";

export const getZHADeviceActions = async (
  el: HTMLElement,
  api: HomeAssistantApi,
  localize: LocalizeFunc,
  device: DeviceRegistryEntry
): Promise<DeviceAction[]> => {
  const zigbeeConnection = device.connections.find(
    (conn) => conn[0] === "zigbee"
  );

  if (!zigbeeConnection) {
    return [];
  }

  const zhaDevice = await fetchZHADevice(api.callWS, zigbeeConnection[1]);

  if (!zhaDevice) {
    return [];
  }

  const actions: DeviceAction[] = [];
  const isGreenPower = zhaDevice.device_type === ZHADeviceType.GreenPower;

  if (!zhaDevice.active_coordinator && !isGreenPower) {
    actions.push({
      label: localize("ui.dialogs.zha_device_info.buttons.reconfigure"),
      icon: mdiCogRefresh,
      action: () => showZHAReconfigureDeviceDialog(el, { device: zhaDevice }),
    });
  }

  if (
    zhaDevice.power_source === "Mains" &&
    (zhaDevice.device_type === ZHADeviceType.Router ||
      zhaDevice.device_type === ZHADeviceType.Coordinator)
  ) {
    actions.push(
      ...[
        {
          label: localize("ui.dialogs.zha_device_info.buttons.add"),
          icon: mdiPlus,
          action: () => navigate(`/config/zha/add/${zhaDevice!.ieee}`),
        },
      ]
    );
  }

  if (!isGreenPower) {
    actions.push(
      ...[
        {
          label: localize("ui.dialogs.zha_device_info.buttons.manage"),
          icon: mdiGroup,
          action: () =>
            navigate(`/config/zha/device/${zhaDevice.ieee}/clusters`),
        },
        {
          label: localize("ui.dialogs.zha_device_info.buttons.view_network"),
          icon: mdiFamilyTree,
          action: () =>
            navigate(`/config/zha/visualization/${zhaDevice!.device_reg_id}`),
        },
      ]
    );
  }

  if (!zhaDevice.active_coordinator) {
    actions.push({
      label: localize("ui.dialogs.zha_device_info.buttons.remove"),
      icon: mdiDelete,
      classes: "warning",
      action: async () => {
        const confirmed = await showConfirmationDialog(el, {
          title: localize(
            "ui.dialogs.zha_device_info.confirmations.remove_title"
          ),
          text: localize(
            "ui.dialogs.zha_device_info.confirmations.remove_text"
          ),
          confirmText: localize("ui.common.remove"),
          dismissText: localize("ui.common.cancel"),
          destructive: true,
        });

        if (!confirmed) {
          return;
        }

        await api.callService("zha", "remove", {
          ieee: zhaDevice.ieee,
        });

        goBack("/config");
      },
    });
  }

  return actions;
};
