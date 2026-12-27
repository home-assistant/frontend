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
  clipboardItem: string | undefined;
  clipboardPasteToastBottomOffset?: number;
  replacingItemKey?: string;
  /** Entity, device, area or floor to start with, ignored when replacing or when it doesn't exist. */
  target?: SingleHassServiceTarget;
  /** Only offer actions that perform a service, for callers that call the service directly, like dashboards. */
  servicesOnly?: boolean;
  /** Documentation page for the help link, the automation docs of the type by default. */
  documentationPath?: string;
}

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

/** Show the add automation element dialog. Outside the config panel, load the `config` fragment first. */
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
      params.get(ADD_AUTOMATION_ELEMENT_QUERY_PARAM) !== dialogParams.type,
  });
};
