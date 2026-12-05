import {
  mdiAirplane,
  mdiHome,
  mdiLock,
  mdiMoonWaningCrescent,
  mdiShield,
  mdiShieldOff,
} from "@mdi/js";
import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import { supportsFeature } from "../common/entity/supports-feature";
import type { LocalizeFunc } from "../common/translations/localize";
import { showEnterCodeDialog } from "../dialogs/enter-code/show-enter-code-dialog";
import type { HomeAssistant } from "../types";
import { getExtendedEntityRegistryEntry } from "./entity/entity_registry";

export const FORMAT_TEXT = "text";
export const FORMAT_NUMBER = "number";

export enum AlarmControlPanelEntityFeature {
  ARM_HOME = 1,
  ARM_AWAY = 2,
  ARM_NIGHT = 4,
  TRIGGER = 8,
  ARM_CUSTOM_BYPASS = 16,
  ARM_VACATION = 32,
}

interface AlarmControlPanelEntityAttributes extends HassEntityStateAttributeBase {
  code_format?: "text" | "number";
  changed_by?: string | null;
  code_arm_required?: boolean;
}

export interface AlarmControlPanelEntity extends HassEntityStateBase {
  attributes: AlarmControlPanelEntityAttributes;
}

export const callAlarmAction = (
  hass: Pick<HomeAssistant, "callService">,
  entity: string,
  action:
    | "arm_away"
    | "arm_home"
    | "arm_night"
    | "arm_vacation"
    | "arm_custom_bypass"
    | "disarm",
  code?: string
) => {
  hass.callService("alarm_control_panel", `alarm_${action}`, {
    entity_id: entity,
    code,
  });
};

export type AlarmMode =
  | "armed_home"
  | "armed_away"
  | "armed_night"
  | "armed_vacation"
  | "armed_custom_bypass"
  | "disarmed";

interface AlarmConfig {
  service: string;
  feature?: AlarmControlPanelEntityFeature;
  path: string;
}
export const ALARM_MODES: Record<AlarmMode, AlarmConfig> = {
  armed_home: {
    feature: AlarmControlPanelEntityFeature.ARM_HOME,
    service: "alarm_arm_home",
    path: mdiHome,
  },
  armed_away: {
    feature: AlarmControlPanelEntityFeature.ARM_AWAY,
    service: "alarm_arm_away",
    path: mdiLock,
  },
  armed_night: {
    feature: AlarmControlPanelEntityFeature.ARM_NIGHT,
    service: "alarm_arm_night",
    path: mdiMoonWaningCrescent,
  },
  armed_vacation: {
    feature: AlarmControlPanelEntityFeature.ARM_VACATION,
    service: "alarm_arm_vacation",
    path: mdiAirplane,
  },
  armed_custom_bypass: {
    feature: AlarmControlPanelEntityFeature.ARM_CUSTOM_BYPASS,
    service: "alarm_arm_custom_bypass",
    path: mdiShield,
  },
  disarmed: {
    service: "alarm_disarm",
    path: mdiShieldOff,
  },
};

export const supportedAlarmModes = (stateObj: AlarmControlPanelEntity) =>
  (Object.keys(ALARM_MODES) as AlarmMode[]).filter((mode) => {
    const feature = ALARM_MODES[mode].feature;
    return !feature || supportsFeature(stateObj, feature);
  });

export const setProtectedAlarmControlPanelMode = async (
  element: HTMLElement,
  callService: HomeAssistant["callService"],
  callWS: HomeAssistant["callWS"],
  localize: LocalizeFunc,
  stateObj: AlarmControlPanelEntity,
  mode: AlarmMode
) => {
  const { service } = ALARM_MODES[mode];

  let code: string | undefined;

  if (
    (mode !== "disarmed" &&
      stateObj.attributes.code_arm_required &&
      stateObj.attributes.code_format) ||
    (mode === "disarmed" && stateObj.attributes.code_format)
  ) {
    const entry = await getExtendedEntityRegistryEntry(
      callWS,
      stateObj.entity_id
    ).catch(() => undefined);
    const defaultCode = entry?.options?.alarm_control_panel?.default_code;

    if (!defaultCode) {
      const disarm = mode === "disarmed";

      const response = await showEnterCodeDialog(element, {
        codeFormat: stateObj.attributes.code_format,
        title: localize(
          `ui.card.alarm_control_panel.${disarm ? "disarm" : "arm"}`
        ),
        submitText: localize(
          `ui.card.alarm_control_panel.${disarm ? "disarm" : "arm"}`
        ),
      });
      if (response == null) {
        throw new Error("Code dialog closed");
      }
      code = response;
    }
  }

  await callService("alarm_control_panel", service, {
    entity_id: stateObj.entity_id,
    code,
  });
};
