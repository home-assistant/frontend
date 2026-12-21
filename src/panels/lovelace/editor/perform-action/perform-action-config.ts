import type {
  HassService,
  HassServices,
  HassServiceTarget,
} from "home-assistant-js-websocket";
import { is } from "superstruct";
import { hasTemplate } from "../../../../common/string/has-template";
import { getAutomationActionType } from "../../../../data/action";
import type { AutomationClipboard } from "../../../../data/automation";
import type { CallServiceActionConfig } from "../../../../data/lovelace/config/action";
import type { ServiceAction } from "../../../../data/script";
import { getService, getServiceFlatFields } from "../../../../data/service";
import type { SingleHassServiceTarget } from "../../../../data/target";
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

const getKeptData = (
  current: ServiceAction,
  service: string | undefined,
  description: HassService | undefined
): ServiceAction["data"] => {
  // The same service keeps its data, even when emptied, so the service
  // defaults don't come back
  if (service === current.action) {
    if (!description?.target || !current.data) {
      return current.data;
    }
    // The target IDs that older configs have in the data move to the target
    return Object.fromEntries(
      Object.entries(current.data).filter(
        ([key]) => !(TARGET_KEYS as readonly string[]).includes(key)
      )
    );
  }
  const fields = new Set(
    getServiceFlatFields(description?.fields ?? {}).map(([key]) => key)
  );
  const data = Object.fromEntries(
    Object.entries(current.data ?? {}).filter(([key]) => fields.has(key))
  );
  return Object.keys(data).length ? data : undefined;
};

/**
 * Switches `config` to the service of `action`. Keeps the target when the new
 * service takes one, the data it has fields for and the other options of
 * `config`. A target picked with the new service replaces the old one, and
 * picking the same service with another target keeps its data.
 */
export const replacePerformAction = (
  config: PerformActionConfig,
  action: ServiceAction,
  services: HassServices
): CallServiceActionConfig => {
  const current = performActionToServiceAction(config);
  const description = getService(services, action.action);
  const data = getKeptData(current, action.action, description);
  const target =
    action.target ??
    (description?.target ? getServiceActionTarget(current) : undefined);
  return serviceActionToPerformAction(
    {
      action: action.action,
      ...(data ? { data } : {}),
      ...(target ? { target } : {}),
    },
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
