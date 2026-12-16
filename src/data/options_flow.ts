import type { HomeAssistant } from "../types";
import type { DataEntryFlowStep } from "./data_entry_flow";

export const createOptionsFlow = (
  callApi: HomeAssistant["callApi"],
  handler: string
) =>
  callApi<DataEntryFlowStep>("POST", "config/config_entries/options/flow", {
    handler,
  });

export const fetchOptionsFlow = (
  callApi: HomeAssistant["callApi"],
  flowId: string
) =>
  callApi<DataEntryFlowStep>(
    "GET",
    `config/config_entries/options/flow/${flowId}`
  );

export const handleOptionsFlowStep = (
  callApi: HomeAssistant["callApi"],
  flowId: string,
  data: Record<string, any>
) =>
  callApi<DataEntryFlowStep>(
    "POST",
    `config/config_entries/options/flow/${flowId}`,
    data
  );

export const deleteOptionsFlow = (
  callApi: HomeAssistant["callApi"],
  flowId: string
) => callApi("DELETE", `config/config_entries/options/flow/${flowId}`);
