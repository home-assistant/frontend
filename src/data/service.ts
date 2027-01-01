import type { HassService, HassServices } from "home-assistant-js-websocket";
import { ensureArray } from "../common/array/ensure-array";
import { computeDomain } from "../common/entity/compute_domain";
import { computeObjectId } from "../common/entity/compute_object_id";
import { isValidEntityId } from "../common/entity/valid_entity_id";
import { combineVisible } from "../components/ha-form/conditions";
import type { HaFormVisible } from "../components/ha-form/types";
import type { Context, HomeAssistant, ServiceCallRequest } from "../types";
import {
  applyFieldVisibility,
  fillVisibleFieldDefaults,
  getHiddenFieldKeys,
} from "./field_visibility";
import type { Action } from "./script";
import type { Selector } from "./selector";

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

// Sections only group fields in the UI, their values are not nested. A field
// inside a section is only shown when both the section and the field are
// visible.
export const getServiceFlatFields = (
  fields: HassService["fields"]
): [string, ServiceField][] =>
  Object.entries(asServiceFields(fields)).flatMap(
    ([key, field]): [string, ServiceField][] => {
      if (!field.fields) {
        return [[key, field]];
      }
      return Object.entries(field.fields).map(([subKey, subField]) => [
        subKey,
        {
          ...subField,
          visible: combineVisible(field.visible, subField.visible),
        },
      ]);
    }
  );

export const fillServiceFieldDefaults = (
  fields: HassService["fields"],
  data: ServiceData,
  loadDefaults: boolean
): { values: ServiceData; changed: boolean } =>
  fillVisibleFieldDefaults(getServiceFlatFields(fields), data, loadDefaults);

export const applyServiceFieldVisibility = (
  fields: HassService["fields"],
  oldData: ServiceData | undefined,
  data: ServiceData
): { data: ServiceData; hidden: Set<string> } =>
  applyFieldVisibility(getServiceFlatFields(fields), oldData, data);

/** The visible required fields of an action that have no value in `data`. */
export const getMissingRequiredFields = (
  fields: HassService["fields"],
  data: ServiceData | undefined
): string[] => {
  const flatFields = getServiceFlatFields(fields);
  const hidden = getHiddenFieldKeys(flatFields, data);
  return flatFields
    .filter(
      ([key, field]) =>
        field.required && !hidden.has(key) && data?.[key] === undefined
    )
    .map(([key]) => key);
};
