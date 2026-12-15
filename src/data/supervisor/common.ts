import type { CallWS } from "../../types";

export interface SupervisorApiCallOptions {
  method?: "get" | "post" | "delete";
  data?: Record<string, any>;
  timeout?: number;
}

export const supervisorApiCall = async <T>(
  callWS: CallWS,
  endpoint: string,
  options?: SupervisorApiCallOptions
): Promise<T> =>
  callWS<T>({
    type: "supervisor/api",
    endpoint,
    method: options?.method || "get",
    timeout: options?.timeout ?? null,
    data: options?.data,
  });
