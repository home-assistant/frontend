import type { HassServiceTarget } from "home-assistant-js-websocket";
import type { SourceFilters } from "../../components/ha-sources-picker";
import type { StateColumnFilters } from "../../panels/config/tools/state/tools-state-filter";
import { historyLogbookTargetParamKeys } from "./history-logbook-query-params";
import {
  decodeQueryParams,
  hasQueryParams,
  queryParamsFromServiceTarget,
  serviceTargetFromQueryParams,
  type QueryParamConfig,
  type QueryParamValues,
  type SearchParamsSource,
} from "./query-params";

export type ToolsStateFilterMode = "targets" | "columns";

export const toolsStateQueryParamConfig = {
  string: [
    "search",
    "mode",
    "entity_filter",
    "state_filter",
    "device_filter",
    "area_filter",
    "attribute_filter",
    "open",
  ],
  list: [...historyLogbookTargetParamKeys, "entity_type", "integration"],
} as const satisfies QueryParamConfig;

export type ToolsStateQueryParams = QueryParamValues<
  typeof toolsStateQueryParamConfig
>;

/** What the States tool shows: its search, filters and open row. */
export interface ToolsStateView {
  search: string;
  mode: ToolsStateFilterMode;
  targets: HassServiceTarget;
  sourceFilters: SourceFilters;
  columnFilters: StateColumnFilters;
  /** The entity whose row is open. */
  open?: string;
}

/**
 * The URL params for a view. Only the filters of the shown mode are written,
 * and Targets, the default mode, is left out.
 */
export const toolsStateParamsFromView = (
  view: ToolsStateView
): ToolsStateQueryParams => {
  const modeParams: ToolsStateQueryParams =
    view.mode === "columns"
      ? {
          mode: "columns",
          entity_filter: view.columnFilters.entity,
          state_filter: view.columnFilters.state,
          device_filter: view.columnFilters.device,
          area_filter: view.columnFilters.area,
          attribute_filter: view.columnFilters.attribute,
        }
      : {
          ...queryParamsFromServiceTarget(
            view.targets,
            historyLogbookTargetParamKeys
          ),
          entity_type: view.sourceFilters.types,
          integration: view.sourceFilters.integrations,
        };

  return { search: view.search, open: view.open, ...modeParams };
};

/** The view a link asks for, or undefined when it has none of the params. */
export const toolsStateViewFromUrl = (
  searchParams: SearchParamsSource
): ToolsStateView | undefined => {
  if (!hasQueryParams(searchParams, toolsStateQueryParamConfig)) {
    return undefined;
  }

  const params = decodeQueryParams(searchParams, toolsStateQueryParamConfig);

  const sourceFilters: SourceFilters = {};

  if (params.entity_type) {
    sourceFilters.types = params.entity_type;
  }

  if (params.integration) {
    sourceFilters.integrations = params.integration;
  }

  return {
    search: params.search ?? "",
    mode: params.mode === "columns" ? "columns" : "targets",
    targets:
      serviceTargetFromQueryParams(params, historyLogbookTargetParamKeys) ?? {},
    sourceFilters,
    columnFilters: {
      entity: params.entity_filter,
      state: params.state_filter,
      device: params.device_filter,
      area: params.area_filter,
      attribute: params.attribute_filter,
    },
    open: params.open,
  };
};
