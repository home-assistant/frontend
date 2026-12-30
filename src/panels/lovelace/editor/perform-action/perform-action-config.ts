import type { HassServiceTarget } from "home-assistant-js-websocket";
import { is } from "superstruct";
import { hasTemplate } from "../../../../common/string/has-template";
import { getAutomationActionType } from "../../../../data/action";
import type { AutomationClipboard } from "../../../../data/automation";
import { portAction } from "../../../../data/automation_replace";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../../data/script";
import type { SingleHassServiceTarget } from "../../../../data/target";
import type { HomeAssistant } from "../../../../types";
import type { ActionRelatedContext } from "../../components/hui-action-editor";
import { actionConfigStructService } from "../structs/action-struct";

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

/** The options of `config` that don't belong to the service, like the confirmation. */
const getPerformActionOptions = (config?: PerformActionConfig) => {
  const {
    action: _action,
    service: _service,
    service_data: _serviceData,
    perform_action: _performAction,
    data: _data,
    target: _target,
    ...options
  } = config ?? {};
  return options;
};

/** Keeps the other options of `config`, like the confirmation. */
export const serviceActionToPerformAction = (
  action: ServiceAction,
  config?: PerformActionConfig
): CallServiceActionConfig => {
  const target =
    action.target ?? (action.entity_id ? { entity_id: action.entity_id } : {});
  return {
    ...getPerformActionOptions(config),
    action: "perform-action",
    perform_action: action.action ?? "",
    // An empty `data` stays, so the service defaults don't come back
    ...(action.data ? { data: action.data } : {}),
    ...(Object.keys(target).length ? { target } : {}),
  };
};

/** Removes the service and keeps the other options, like the confirmation. */
export const removePerformAction = (
  config: PerformActionConfig
): PerformActionConfig => ({
  ...getPerformActionOptions(config),
  action: "perform-action",
});

const isMappingOrEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "object" && !Array.isArray(value));

/**
 * Accepts what the card editors accept, so applying it can't push them into
 * YAML mode. An empty `data` is left out when applied, so it may be `null`.
 */
export const isPerformActionConfig = (
  value: unknown
): value is PerformActionConfig => {
  if (!value || typeof value !== "object") {
    return false;
  }
  const { data, service_data, ...rest } = value as Record<string, unknown>;
  return (
    is(rest, actionConfigStructService) &&
    [data, service_data].every(isMappingOrEmpty)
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

/**
 * Switches `config` to the service of `action` like Replace in the automation
 * editor, and keeps the other options of `config`. Picking the same service
 * with another target keeps its data.
 */
export const replacePerformAction = (
  config: PerformActionConfig,
  action: ServiceAction,
  states: HomeAssistant["states"],
  entities: HomeAssistant["entities"],
  devices: HomeAssistant["devices"],
  areas: HomeAssistant["areas"],
  services: HomeAssistant["services"]
): CallServiceActionConfig => {
  const current = performActionToServiceAction(config);
  if (action.action !== current.action) {
    return serviceActionToPerformAction(
      portAction(
        current,
        action,
        states,
        entities,
        devices,
        areas,
        services
      ) as ServiceAction,
      config
    );
  }
  // The same service keeps its data, even when emptied, so the service
  // defaults don't come back. Only the target IDs that older configs have in
  // the data make way for the picked target.
  const data =
    current.data &&
    Object.fromEntries(
      Object.entries(current.data).filter(
        ([key]) => !(TARGET_KEYS as readonly string[]).includes(key)
      )
    );
  return serviceActionToPerformAction(
    { action: action.action, target: action.target, ...(data ? { data } : {}) },
    config
  );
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
