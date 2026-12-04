import type { LocalizeFunc } from "../../../../common/translations/localize";
import { caseInsensitiveStringCompare } from "../../../../common/string/compare";
import type { DeviceTrigger } from "../../../../data/device/device_automation";
import {
  fetchDeviceTriggers,
  localizeDeviceAutomationTrigger,
  sortDeviceAutomations,
} from "../../../../data/device/device_automation";
import type { CallWS, HomeAssistant } from "../../../../types";

export interface LabeledDeviceTrigger {
  trigger: DeviceTrigger;
  label: string;
}

/**
 * Fetch the triggers of the device itself. Triggers tied to an entity are
 * reachable through that entity, so they are left out. A failed fetch gives
 * no triggers.
 */
export const fetchDeviceLevelTriggers = async (
  callWS: CallWS,
  deviceId: string
): Promise<DeviceTrigger[]> => {
  try {
    const triggers = await fetchDeviceTriggers(callWS, deviceId);
    return triggers.filter((trigger) => !trigger.entity_id);
  } catch (_err) {
    return [];
  }
};

/**
 * Label device-level triggers and sort them: secondary triggers last, then
 * by label. Device-level triggers have no entity, so their label never needs
 * the states or the entity registry.
 */
export const labelDeviceTriggers = (
  triggers: DeviceTrigger[],
  localize: LocalizeFunc,
  formatEntityName: HomeAssistant["formatEntityName"],
  language: string
): LabeledDeviceTrigger[] =>
  triggers
    .map((trigger) => ({
      trigger,
      label: localizeDeviceAutomationTrigger(
        localize,
        {},
        formatEntityName,
        [],
        trigger
      ),
    }))
    .sort(
      (a, b) =>
        sortDeviceAutomations(a.trigger, b.trigger) ||
        caseInsensitiveStringCompare(a.label, b.label, language)
    );

/** The trigger config for a new automation, without the listing metadata. */
export const deviceTriggerConfig = (trigger: DeviceTrigger): DeviceTrigger => {
  const { metadata: _metadata, ...config } = trigger;
  return config;
};
