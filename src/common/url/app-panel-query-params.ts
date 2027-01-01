import type { QueryParamConfig } from "./query-params";

// `?kiosk=1` opens an app panel without the sidebar and header
export const appPanelQueryParamConfig = {
  boolean: [{ key: "kiosk", trueValue: "1" }],
} as const satisfies QueryParamConfig;
