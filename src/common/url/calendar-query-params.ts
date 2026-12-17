import type { QueryParamConfig } from "./query-params";

export const calendarQueryParamConfig = {
  string: ["entity_id"],
  boolean: [{ key: "add_event", trueValue: "true" }],
} as const satisfies QueryParamConfig;
