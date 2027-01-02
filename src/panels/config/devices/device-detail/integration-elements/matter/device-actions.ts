import {
  mdiAccessPoint,
  mdiAccountLock,
  mdiChatProcessing,
  mdiChatQuestion,
  mdiDownloadNetwork,
  mdiExportVariant,
  mdiRouterWireless,
  mdiWifiSync,
} from "@mdi/js";
import { isComponentLoaded } from "../../../../../../common/config/is_component_loaded";
import { navigate } from "../../../../../../common/navigate";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import type { MatterNetworkAction } from "../../../../../../data/matter";
import {
  NetworkType,
  getMatterNetworkCapabilities,
  getMatterNodeDiagnostics,
  matterNetworkActions,
  runMatterNetworkAction,
} from "../../../../../../data/matter";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../../../dialogs/generic/show-dialog-box";
import type { HomeAssistant } from "../../../../../../types";
import { showToast } from "../../../../../../util/toast";
import { showMatterManageFabricsDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-manage-fabrics";
import { showMatterOpenCommissioningWindowDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-open-commissioning-window";
import { showMatterPingNodeDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-ping-node";
import { showMatterReinterviewNodeDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-reinterview-node";
import { showMatterLockManageDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-lock-manage";
import type { DeviceAction } from "../../../ha-config-device-page";

const NETWORK_ACTION_ICONS: Record<MatterNetworkAction, string> = {
  import_thread_dataset: mdiDownloadNetwork,
  adopt_thread_network: mdiRouterWireless,
  import_wifi_credentials: mdiWifiSync,
};

const runNetworkAction = async (
  el: HTMLElement,
  callWS: HomeAssistant["callWS"],
  localize: LocalizeFunc,
  hassConfig: HomeAssistant["config"],
  deviceId: string,
  action: MatterNetworkAction
) => {
  const confirmed = await showConfirmationDialog(el, {
    title: localize(`ui.panel.config.matter.network_actions.${action}.title`),
    text: localize(`ui.panel.config.matter.network_actions.${action}.text`),
    confirmText: localize(
      `ui.panel.config.matter.network_actions.${action}.confirm`
    ),
    dismissText: localize("ui.common.cancel"),
  });
  if (!confirmed) {
    return;
  }
  try {
    await runMatterNetworkAction(callWS, deviceId, action);
  } catch (err: any) {
    showAlertDialog(el, {
      title: localize(
        `ui.panel.config.matter.network_actions.${action}.failed`
      ),
      text: err.message,
    });
    return;
  }
  showToast(el, {
    message: localize(`ui.panel.config.matter.network_actions.${action}.done`),
    action:
      action !== "import_wifi_credentials" &&
      isComponentLoaded(hassConfig, "thread")
        ? {
            text: localize(
              "ui.panel.config.matter.device_actions.view_thread_network"
            ),
            action: () => navigate("/config/thread"),
          }
        : undefined,
  });
};

export const getMatterDeviceDefaultActions = (
  el: HTMLElement,
  localize: LocalizeFunc,
  device: DeviceRegistryEntry
): DeviceAction[] => {
  if (device.via_device_id !== null) {
    // only show device actions for top level nodes (so not bridged)
    return [];
  }

  const actions: DeviceAction[] = [];

  actions.push({
    label: localize("ui.panel.config.matter.device_actions.ping_device"),
    icon: mdiChatQuestion,
    action: () =>
      showMatterPingNodeDialog(el, {
        device_id: device.id,
      }),
  });

  return actions;
};

export const getMatterDeviceActions = async (
  el: HTMLElement,
  callWS: HomeAssistant["callWS"],
  localize: LocalizeFunc,
  hassConfig: HomeAssistant["config"],
  entities: HomeAssistant["entities"],
  user: HomeAssistant["user"],
  device: DeviceRegistryEntry
): Promise<DeviceAction[]> => {
  if (device.via_device_id !== null) {
    // only show device actions for top level nodes (so not bridged)
    return [];
  }

  const nodeDiagnostics = await getMatterNodeDiagnostics(callWS, device.id);

  const actions: DeviceAction[] = [];

  if (nodeDiagnostics.available) {
    // actions that can only be performed if the device is alive
    actions.push({
      label: localize(
        "ui.panel.config.matter.device_actions.open_commissioning_window"
      ),
      icon: mdiExportVariant,
      action: () =>
        showMatterOpenCommissioningWindowDialog(el, {
          device_id: device.id,
        }),
    });
    actions.push({
      label: localize("ui.panel.config.matter.device_actions.manage_fabrics"),
      icon: mdiExportVariant,
      action: () =>
        showMatterManageFabricsDialog(el, {
          device_id: device.id,
        }),
    });
    actions.push({
      label: localize(
        "ui.panel.config.matter.device_actions.reinterview_device"
      ),
      icon: mdiChatProcessing,
      action: () =>
        showMatterReinterviewNodeDialog(el, {
          device_id: device.id,
        }),
    });

    if (user?.is_admin) {
      // A core without the command offers none.
      const capabilities = await getMatterNetworkCapabilities(
        callWS,
        device.id
      ).catch(() => ({}));
      for (const action of matterNetworkActions(capabilities)) {
        actions.push({
          label: localize(`ui.panel.config.matter.device_actions.${action}`),
          icon: NETWORK_ACTION_ICONS[action],
          action: () =>
            runNetworkAction(
              el,
              callWS,
              localize,
              hassConfig,
              device.id,
              action
            ),
        });
      }
    }
  }

  if (
    nodeDiagnostics.network_type === NetworkType.THREAD &&
    isComponentLoaded(hassConfig, "thread")
  ) {
    actions.push({
      label: localize(
        "ui.panel.config.matter.device_actions.view_thread_network"
      ),
      icon: mdiAccessPoint,
      action: () => navigate("/config/thread"),
    });
  }

  // Check if this device has a lock entity and supports user management
  const lockEntity = Object.values(entities).find(
    (entity) =>
      entity.device_id === device.id && entity.entity_id.startsWith("lock.")
  );

  if (lockEntity) {
    actions.push({
      label: localize("ui.panel.config.matter.device_actions.manage_lock"),
      icon: mdiAccountLock,
      action: () =>
        showMatterLockManageDialog(el, {
          entity_id: lockEntity.entity_id,
        }),
    });
  }

  return actions;
};
