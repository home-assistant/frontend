import type { HomeAssistant } from "../types";

export interface ConfigUpdateValues {
  location_name: string;
  latitude: number;
  longitude: number;
  elevation: number;
  radius: number;
  unit_system: "metric" | "us_customary";
  time_zone: string;
  external_url?: string | null;
  internal_url?: string | null;
  prefer_internal_url?: boolean;
  currency?: string | null;
  country?: string | null;
  language?: string | null;
  update_units?: boolean;
}

export interface CheckConfigResult {
  result: "valid" | "invalid";
  errors: string | null;
  warnings: string | null;
}

export const saveCoreConfig = (
  callWS: HomeAssistant["callWS"],
  values: Partial<ConfigUpdateValues>
) =>
  callWS<undefined>({
    type: "config/core/update",
    ...values,
  });

export const detectCoreConfig = (callWS: HomeAssistant["callWS"]) =>
  callWS<Partial<ConfigUpdateValues>>({
    type: "config/core/detect",
  });

export const checkCoreConfig = (callApi: HomeAssistant["callApi"]) =>
  callApi<CheckConfigResult>("POST", "config/core/check_config");
