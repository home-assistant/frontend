import type { DeviceRegistryEntry } from "../../../../../../data/device/device_registry";
import { fetchZwaveNodeAlerts } from "../../../../../../data/zwave_js";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import type { HomeAssistant } from "../../../../../../types";
import type { DeviceAlert } from "../../../ha-config-device-page";

export const getZwaveDeviceAlerts = async (
  callWS: HomeAssistant["callWS"],
  localize: LocalizeFunc,
  device: DeviceRegistryEntry
): Promise<DeviceAlert[]> => {
  const nodeAlerts = await fetchZwaveNodeAlerts(callWS, device.id);
  const deviceAlerts: DeviceAlert[] = [];

  if (nodeAlerts?.is_embedded === false) {
    deviceAlerts.push({
      level: "info",
      text: localize(
        "ui.panel.config.zwave_js.device_info.custom_device_config"
      ),
    });
  }

  if (!nodeAlerts?.comments?.length) {
    return deviceAlerts;
  }

  deviceAlerts.push(
    ...nodeAlerts.comments.map((comment) => ({
      level: comment.level,
      text: comment.text,
    }))
  );
  return deviceAlerts;
};
