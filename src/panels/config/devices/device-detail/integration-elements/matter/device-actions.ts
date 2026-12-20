import {
  mdiAccessPoint,
  mdiAccountLock,
  mdiChatProcessing,
  mdiChatQuestion,
  mdiExportVariant,
} from "@mdi/js";
import { isComponentLoaded } from "../../../../../../common/config/is_component_loaded";
import { navigate } from "../../../../../../common/navigate";
import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import {
  NetworkType,
  getMatterNodeDiagnostics,
} from "../../../../../../data/matter";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import type { HomeAssistant } from "../../../../../../types";
import { showMatterManageFabricsDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-manage-fabrics";
import { showMatterOpenCommissioningWindowDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-open-commissioning-window";
import { showMatterPingNodeDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-ping-node";
import { showMatterReinterviewNodeDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-reinterview-node";
import { showMatterLockManageDialog } from "../../../../integrations/integration-panels/matter/show-dialog-matter-lock-manage";
import type { DeviceAction } from "../../../ha-config-device-page";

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
