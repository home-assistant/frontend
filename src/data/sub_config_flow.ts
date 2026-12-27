import type { HomeAssistant } from "../types";
import type { DataEntryFlowStep } from "./data_entry_flow";

const HEADERS = {
  "HA-Frontend-Base": `${location.protocol}//${location.host}`,
};

export const createSubConfigFlow = (
  callApi: HomeAssistant["callApi"],
  configEntryId: string,
  subFlowType: string,
  subentry_id?: string
) =>
  callApi<DataEntryFlowStep>(
    "POST",
    "config/config_entries/subentries/flow",
    {
      handler: [configEntryId, subFlowType],
      subentry_id,
    },
    HEADERS
  );

export const fetchSubConfigFlow = (
  callApi: HomeAssistant["callApi"],
  flowId: string
) =>
  callApi<DataEntryFlowStep>(
    "GET",
    `config/config_entries/subentries/flow/${flowId}`,
    undefined,
    HEADERS
  );

export const handleSubConfigFlowStep = (
  callApi: HomeAssistant["callApi"],
  flowId: string,
  data: Record<string, any>
) =>
  callApi<DataEntryFlowStep>(
    "POST",
    `config/config_entries/subentries/flow/${flowId}`,
    data,
    HEADERS
  );

export const deleteSubConfigFlow = (
  callApi: HomeAssistant["callApi"],
  flowId: string
) => callApi("DELETE", `config/config_entries/subentries/flow/${flowId}`);
