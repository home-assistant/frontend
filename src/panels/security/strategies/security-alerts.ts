import type { HassEntityState } from "home-assistant-js-websocket";
import {
  computeAlertActiveStates,
  isAlertActive,
} from "../../../common/entity/alert_active";
import { computeDomain } from "../../../common/entity/compute_domain";
import type {
  SecurityAlertEntityConfig,
  SecurityAlertSeverity,
} from "../../../data/frontend";
import type { HomeAssistant } from "../../../types";
import type { AlertCardConfig } from "../../lovelace/cards/types";
import type { StateCondition } from "../../lovelace/common/validate-condition";

const DANGER_BINARY_SENSOR_DEVICE_CLASSES = [
  "carbon_monoxide",
  "gas",
  "glass_break",
  "heat",
  "moisture",
  "safety",
  "smoke",
] as const;

type DangerBinarySensorDeviceClass =
  (typeof DANGER_BINARY_SENSOR_DEVICE_CLASSES)[number];

const DANGER_BINARY_SENSOR_DEVICE_CLASS_SET =
  new Set<DangerBinarySensorDeviceClass>(DANGER_BINARY_SENSOR_DEVICE_CLASSES);

const isDangerBinarySensorDeviceClass = (
  deviceClass: string
): deviceClass is DangerBinarySensorDeviceClass =>
  DANGER_BINARY_SENSOR_DEVICE_CLASS_SET.has(
    deviceClass as DangerBinarySensorDeviceClass
  );

export const computeDefaultSecurityAlertSeverity = (
  stateObj?: HassEntityState
): SecurityAlertSeverity => {
  if (!stateObj) {
    return "warning";
  }

  const domain = computeDomain(stateObj.entity_id);
  if (domain === "alarm_control_panel") {
    return "alert";
  }
  if (domain === "binary_sensor") {
    const deviceClass = stateObj.attributes.device_class;
    return typeof deviceClass === "string" &&
      isDangerBinarySensorDeviceClass(deviceClass)
      ? "alert"
      : "warning";
  }
  return "warning";
};

export const computeDefaultSecurityAlertVisibility = (
  entityId: string
): StateCondition[] => {
  const states = computeAlertActiveStates(entityId);

  return [
    {
      condition: "state",
      entity: entityId,
      state: states.length === 1 ? states[0] : states,
    },
  ];
};

export const resolveSecurityAlertSeverity = (
  alertEntity: SecurityAlertEntityConfig,
  stateObj?: HassEntityState
): SecurityAlertSeverity =>
  alertEntity.severity ?? computeDefaultSecurityAlertSeverity(stateObj);

export const isSecurityAlertActive = (
  states: HomeAssistant["states"],
  entityId: string
): boolean => {
  const stateObj = states[entityId];

  return !!stateObj && isAlertActive(stateObj);
};

export const filterSecurityAlertEntities = (
  alertEntities: SecurityAlertEntityConfig[],
  hass: HomeAssistant,
  severity: SecurityAlertSeverity
): SecurityAlertEntityConfig[] =>
  alertEntities.filter(
    (alertEntity) =>
      resolveSecurityAlertSeverity(
        alertEntity,
        hass.states[alertEntity.entity]
      ) === severity
  );

export const computeSecurityAlertCardConfig = (
  stateObj: HassEntityState | undefined,
  alertEntity: SecurityAlertEntityConfig
): AlertCardConfig => {
  const severity = resolveSecurityAlertSeverity(alertEntity, stateObj);
  return {
    type: "alert",
    entity: alertEntity.entity,
    alert_color: severity === "alert" ? "red" : "amber",
    visibility: computeDefaultSecurityAlertVisibility(alertEntity.entity),
  };
};
