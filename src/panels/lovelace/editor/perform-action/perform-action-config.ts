import type { HassServiceTarget } from "home-assistant-js-websocket";
import { hasTemplate } from "../../../../common/string/has-template";
import { getAutomationActionType } from "../../../../data/action";
import type { AutomationClipboard } from "../../../../data/automation";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../../data/script";
import type { SingleHassServiceTarget } from "../../../../data/target";
import type { ActionRelatedContext } from "../../components/hui-action-editor";

/** A dashboard action that performs a service, maybe without one picked yet. */
export type PerformActionConfig = Omit<
  CallServiceActionConfig,
  "perform_action"
> & {
  perform_action?: string;
};

/** The service of a dashboard action, also from the legacy `service` key. */
export const getPerformActionService = (
  config: PerformActionConfig
): string | undefined => config.perform_action || config.service || undefined;

/** Converts a dashboard action to the action format of scripts. */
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

/**
 * Converts a script action to a dashboard action. Keeps the other options of
 * `config`, like the confirmation, and replaces the legacy keys.
 */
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

/** Whether a value, like one written in YAML, is an action that performs a service. */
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
    )
  );
};

const TARGET_KEYS = ["entity_id", "device_id", "area_id"] as const;

/** The target of an action, with the IDs that older configs have in the data. */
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

/**
 * The action in the automation clipboard, when a dashboard can perform it:
 * it performs a service without templates, which dashboards don't render.
 */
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
    hasTemplate([action.action, action.data, action.target])
  ) {
    return undefined;
  }
  return action;
};

/** The target the add dialog starts with: the entity or area of the card. */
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
