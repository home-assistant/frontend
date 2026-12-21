import type { HassServiceTarget } from "home-assistant-js-websocket";
import { hasTemplate } from "../../../../common/string/has-template";
import { getAutomationActionType } from "../../../../data/action";
import type { AutomationClipboard } from "../../../../data/automation";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../../data/script";
import type { SingleHassServiceTarget } from "../../../../data/target";
import type { ActionRelatedContext } from "../../components/hui-action-editor";

/** Can be without a service, while none is picked yet. */
export type PerformActionConfig = Omit<
  CallServiceActionConfig,
  "perform_action"
> & {
  perform_action?: string;
};

export const getPerformActionService = (
  config: PerformActionConfig
): string | undefined => config.perform_action || config.service || undefined;

export const performActionToServiceAction = (
  config: PerformActionConfig
): ServiceAction => {
  const data = config.data ?? config.service_data;
  return {
    action: getPerformActionService(config),
    ...(data ? { data } : {}),
    ...(config.target ? { target: config.target } : {}),
  };
};

/** Keeps the other options of `config`, like the confirmation. */
export const serviceActionToPerformAction = (
  action: ServiceAction,
  config?: PerformActionConfig
): CallServiceActionConfig => {
  const {
    action: _action,
    service: _service,
    service_data: _serviceData,
    perform_action: _performAction,
    data: _data,
    target: _target,
    ...options
  } = config ?? {};
  const target =
    action.target ?? (action.entity_id ? { entity_id: action.entity_id } : {});
  return {
    ...options,
    action: "perform-action",
    perform_action: action.action ?? "",
    // An empty `data` stays, so the service defaults don't come back
    ...(action.data ? { data: action.data } : {}),
    ...(Object.keys(target).length ? { target } : {}),
  };
};

const isMappingOrEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "object" && !Array.isArray(value));

const isIdOrIds = (value: unknown): boolean =>
  typeof value === "string" ||
  (Array.isArray(value) && value.every((id) => typeof id === "string"));

// An emptied ID reads as `null`, which the target chips can't count
const isTargetOrEmpty = (value: unknown): boolean => {
  if (value === undefined || value === null) {
    return true;
  }
  if (!isMappingOrEmpty(value)) {
    return false;
  }
  const { exclude, ...ids } = value as Record<string, unknown>;
  return (
    Object.values(ids).every(isIdOrIds) &&
    isMappingOrEmpty(exclude) &&
    Object.values(exclude ?? {}).every(isIdOrIds)
  );
};

export const isPerformActionConfig = (
  value: unknown
): value is PerformActionConfig => {
  if (!value || typeof value !== "object") {
    return false;
  }
  const config = value as Record<string, unknown>;
  return (
    (config.action === "perform-action" || config.action === "call-service") &&
    (["perform_action", "service"] as const).every(
      (key) => config[key] === undefined || typeof config[key] === "string"
    ) &&
    (["data", "service_data"] as const).every((key) =>
      isMappingOrEmpty(config[key])
    ) &&
    isTargetOrEmpty(config.target)
  );
};

const TARGET_KEYS = [
  "entity_id",
  "device_id",
  "area_id",
  "floor_id",
  "label_id",
] as const;

/** Also reads the IDs that older configs have in `data`. */
export const getServiceActionTarget = (
  action: ServiceAction
): HassServiceTarget => {
  const target: HassServiceTarget = { ...action.target };
  for (const key of TARGET_KEYS) {
    const value = action.data?.[key] as string | string[] | undefined;
    if (value && !target[key]) {
      target[key] = value;
    }
  }
  return target;
};

/** Only without templates, which dashboards don't render. */
export const getPastePerformAction = (
  clipboard?: AutomationClipboard
): ServiceAction | undefined => {
  const action = clipboard?.action as ServiceAction | undefined;
  if (
    !action ||
    getAutomationActionType(action) !== "service" ||
    typeof action.action !== "string" ||
    !action.action.includes(".") ||
    typeof action.target === "string" ||
    hasTemplate([action.action, action.entity_id, action.data, action.target])
  ) {
    return undefined;
  }
  return action;
};

export const getPerformActionTarget = (
  context?: ActionRelatedContext
): SingleHassServiceTarget | undefined => {
  if (context?.entity_id) {
    return { entity_id: context.entity_id };
  }
  if (context?.area_id) {
    return { area_id: context.area_id };
  }
  return undefined;
};
