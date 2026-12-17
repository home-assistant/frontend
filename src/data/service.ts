import type { HassService, HassServices } from "home-assistant-js-websocket";
import { ensureArray } from "../common/array/ensure-array";
import { computeDomain } from "../common/entity/compute_domain";
import { computeObjectId } from "../common/entity/compute_object_id";
import { isValidEntityId } from "../common/entity/valid_entity_id";
import { hasTemplate } from "../common/string/has-template";
import { deepEqual } from "../common/util/deep-equal";
import {
  combineVisible,
  getConditionFields,
  getHiddenFields,
} from "../components/ha-form/conditions";
import type {
  HaFormDataContainer,
  HaFormVisible,
} from "../components/ha-form/types";
import type { Context, HomeAssistant, ServiceCallRequest } from "../types";
import type { Action } from "./script";
import { fillFieldDefaults, type Selector } from "./selector";

export const callExecuteScript = (
  callWS: HomeAssistant["callWS"],
  sequence: Action | Action[]
): Promise<{ context: Context; response: Record<string, any> | null }> =>
  callWS({
    type: "execute_script",
    sequence,
  });

export const serviceCallWillDisconnect = (
  domain: string,
  service: string,
  serviceData?: Record<string, any>
) =>
  (domain === "homeassistant" && ["restart", "stop"].includes(service)) ||
  (domain === "update" &&
    service === "install" &&
    [
      "update.home_assistant_core_update",
      "update.home_assistant_operating_system_update",
    ].includes(serviceData?.entity_id));

// Core merges the target into the service data, so a target entity_id
// replaces the legacy service data one rather than adding to it. Its schema
// also accepts comma separated ids and lowercases them.
export const getServiceCallEntityIds = (
  serviceData?: ServiceCallRequest["serviceData"],
  target?: ServiceCallRequest["target"]
): string[] => [
  ...new Set(
    (ensureArray(target?.entity_id ?? serviceData?.entity_id) ?? [])
      .filter((id): id is string => typeof id === "string")
      .flatMap((id) => id.split(","))
      .map((id) => id.trim().toLowerCase())
      .filter(isValidEntityId)
  ),
];

export interface ServiceField extends Omit<
  HassService["fields"][string],
  "selector"
> {
  selector?: Selector;
  visible?: HaFormVisible;
  collapsed?: boolean;
  fields?: Record<string, ServiceField>;
}

type ServiceData = Record<string, unknown>;

export const getService = (
  services: HassServices,
  action: string | undefined
): HassService | undefined => {
  if (!action?.includes(".")) {
    return undefined;
  }
  return services[computeDomain(action)]?.[computeObjectId(action)];
};

const asServiceFields = (fields: HassService["fields"]) =>
  fields as Record<string, ServiceField>;

// Sections only group fields in the UI, their values are not nested.
export const getServiceFlatFields = (
  fields: HassService["fields"]
): [string, ServiceField][] =>
  Object.entries(asServiceFields(fields)).flatMap(([key, field]) =>
    field.fields
      ? Object.entries(field.fields)
      : [[key, field] as [string, ServiceField]]
  );

// Fields inside a section are only shown when both the section and the field
// are visible.
export const getServiceFieldVisibility = (
  fields: HassService["fields"]
): [string, HaFormVisible | undefined][] =>
  Object.entries(asServiceFields(fields)).flatMap(([key, field]) =>
    field.fields
      ? Object.entries(field.fields).map(
          ([subKey, subField]): [string, HaFormVisible] => [
            subKey,
            combineVisible(field.visible, subField.visible),
          ]
        )
      : [[key, field.visible] as [string, HaFormVisible | undefined]]
  );

export const getServiceFieldDefaults = (
  fields: HassService["fields"]
): HaFormDataContainer => {
  const defaults: HaFormDataContainer = {};
  for (const [key, field] of getServiceFlatFields(fields)) {
    if (field.default !== undefined) {
      defaults[key] = field.default as HaFormDataContainer[string];
    } else if (
      field.required &&
      field.selector &&
      "boolean" in field.selector
    ) {
      // fillFieldDefaults sets these to false, evaluate them the same way
      defaults[key] = false;
    }
  }
  return defaults;
};

// Like in config flows and blueprints, a field without a value is evaluated
// with its default. A template is only known when the action runs, so a
// condition on a field holding one never hides anything.
export const getServiceHiddenFields = (
  visibility: [string, HaFormVisible | undefined][],
  defaults: HaFormDataContainer,
  data: Record<string, any> | undefined
): Set<string> => {
  const values = { ...defaults };
  const templates = new Set<string>();
  for (const [key, value] of Object.entries(data ?? {})) {
    if (value !== undefined) {
      values[key] = value;
    }
    if (hasTemplate(value)) {
      templates.add(key);
    }
  }
  return getHiddenFields(
    visibility.map(([key, visible]) => [
      key,
      visible === undefined || typeof visible === "boolean"
        ? visible
        : ensureArray(visible).filter(
            (condition) =>
              !getConditionFields(condition).some((field) =>
                templates.has(field)
              )
          ),
    ]),
    values
  );
};

const getHidden = (fields: HassService["fields"], data: ServiceData) =>
  getServiceHiddenFields(
    getServiceFieldVisibility(fields),
    getServiceFieldDefaults(fields),
    data
  );

// Hidden fields get no default. Values already set are kept, so opening an
// action does not change it.
export const fillServiceFieldDefaults = (
  fields: HassService["fields"],
  data: ServiceData,
  loadDefaults: boolean
): { values: ServiceData; changed: boolean } => {
  const filled = fillFieldDefaults(
    data,
    getServiceFlatFields(fields),
    loadDefaults
  ).values;
  const values = { ...filled };
  getHidden(fields, filled).forEach((key) => {
    if (!(key in data)) {
      delete values[key];
    }
  });
  return { values, changed: !deepEqual(values, data) };
};

// Hidden fields lose their value, and fields that show again get their default
// back, like in a new action.
export const applyServiceFieldVisibility = (
  fields: HassService["fields"],
  oldData: ServiceData | undefined,
  data: ServiceData
): { data: ServiceData; hidden: Set<string> } => {
  const flatFields = getServiceFlatFields(fields);
  let previous = oldData;
  let current = data;
  // A restored default can hide or show other fields, settle until nothing
  // changes. The bound guards against conditions that keep flipping.
  for (let i = 0; i <= flatFields.length; i++) {
    const hidden = getHidden(fields, current);
    const wasHidden = previous ? getHidden(fields, previous) : new Set();
    const visibleData = { ...current };
    hidden.forEach((key) => delete visibleData[key]);
    const next = fillFieldDefaults(
      visibleData,
      flatFields.filter(([key]) => wasHidden.has(key) && !hidden.has(key)),
      true
    ).values;
    if (deepEqual(next, current)) {
      return { data: next, hidden };
    }
    previous = current;
    current = next;
  }
  return { data: current, hidden: getHidden(fields, current) };
};
