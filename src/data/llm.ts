import type { HomeAssistant } from "../types";

export interface LLMApi {
  id: string;
  name: string;
}

export const fetchLLMApis = (callWS: HomeAssistant["callWS"]) =>
  callWS<{ apis: LLMApi[] }>({ type: "llm/api/list" }).then(
    (result) => result.apis
  );
