import type { HassServiceTarget } from "home-assistant-js-websocket";
import { fireEvent } from "../../../common/dom/fire_event";
import type { SingleHassServiceTarget } from "../../../data/target";
import type { HomeAssistant } from "../../../types";

export const PASTE_VALUE = "__paste__";

export const ADD_AUTOMATION_ELEMENT_QUERY_PARAM = "add_automation_element";
export const ADD_AUTOMATION_ELEMENT_ENTITY_TARGET_PARAM = "target_entity_id";
export const ADD_AUTOMATION_ELEMENT_DEVICE_TARGET_PARAM = "target_device_id";
export const ADD_AUTOMATION_ELEMENT_AREA_TARGET_PARAM = "target_area_id";

/** Parameters for the add automation element dialog. */
export interface AddAutomationElementDialogParams {
  type: "trigger" | "condition" | "action";
  add: (key: string, target?: HassServiceTarget) => void;
  /** Element type in the clipboard, offered to paste. Pass it only when the caller can take that element. */
  clipboardItem: string | undefined;
  clipboardPasteToastBottomOffset?: number;
  replacingItemKey?: string;
  /** Target to start with, ignored when replacing or when it doesn't exist. */
  target?: SingleHassServiceTarget;
  /** Only offer actions that perform a service, for callers that call the service directly, like dashboards. */
  servicesOnly?: boolean;
}

/** Whether the entity, device or area of the target exists. */
export const isExistingTarget = (
  target: SingleHassServiceTarget,
  states: HomeAssistant["states"],
  devices: HomeAssistant["devices"],
  areas: HomeAssistant["areas"]
): boolean => {
  if (target.entity_id) {
    return !!states[target.entity_id];
  }
  if (target.device_id) {
    return !!devices[target.device_id];
  }
  if (target.area_id) {
    return !!areas[target.area_id];
  }
  return !!(target.floor_id || target.label_id);
};

/** Get the target from the query parameters. */
export const getAddAutomationElementTargetFromQuery = (
  states: HomeAssistant["states"],
  devices: HomeAssistant["devices"],
  areas: HomeAssistant["areas"],
  type: AddAutomationElementDialogParams["type"]
): SingleHassServiceTarget | undefined => {
  const params = new URLSearchParams(window.location.search);

  if (params.get(ADD_AUTOMATION_ELEMENT_QUERY_PARAM) !== type) {
    return undefined;
  }

  const entityId = params.get(ADD_AUTOMATION_ELEMENT_ENTITY_TARGET_PARAM);
  if (entityId && states[entityId]) {
    return { entity_id: entityId };
  }

  const deviceId = params.get(ADD_AUTOMATION_ELEMENT_DEVICE_TARGET_PARAM);
  if (deviceId && devices[deviceId]) {
    return { device_id: deviceId };
  }

  const areaId = params.get(ADD_AUTOMATION_ELEMENT_AREA_TARGET_PARAM);
  if (areaId && areas[areaId]) {
    return { area_id: areaId };
  }

  return undefined;
};

const loadDialog = () => import("./add-automation-element-dialog");

/** Show the add automation element dialog. */
export const showAddAutomationElementDialog = (
  element: HTMLElement,
  dialogParams: AddAutomationElementDialogParams
): void => {
  const params = new URLSearchParams(window.location.search);
  fireEvent(element, "show-dialog", {
    dialogTag: "add-automation-element-dialog",
    dialogImport: loadDialog,
    dialogParams,
    addHistory:
      !!dialogParams.target ||
      params.get(ADD_AUTOMATION_ELEMENT_QUERY_PARAM) !== dialogParams.type,
  });
};
