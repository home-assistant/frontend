import type { DataTableFiltersValues } from "../../data/data_table_filters";
import {
  ATTRIBUTE_FILTER,
  attributeFilterText,
} from "../../panels/config/tools/state/tools-state-filter";
import {
  floorAreasFilterFromParams,
  floorAreasFilterParams,
  listFilterFromParams,
  listFilterIds,
  listFilterNone,
} from "./filter-query-params";
import {
  decodeQueryParams,
  hasQueryParams,
  type QueryParamConfig,
  type QueryParamValues,
  type SearchParamsSource,
} from "./query-params";

// The filters share their names with the entities table's, so a link reads
// the same on both
export const toolsStateQueryParamConfig = {
  string: ["search", "attribute", "open"],
  list: [
    "floor",
    "area",
    "device",
    "entity",
    "device_class",
    "domain",
    "entity_domain",
    "label",
    "state",
  ],
  boolean: [
    { key: "no_area", trueValue: "1" },
    { key: "no_device", trueValue: "1" },
    { key: "no_device_class", trueValue: "1" },
    { key: "no_label", trueValue: "1" },
  ],
} as const satisfies QueryParamConfig;

export type ToolsStateQueryParams = QueryParamValues<
  typeof toolsStateQueryParamConfig
>;

export interface ToolsStateView {
  search: string;
  filters: DataTableFiltersValues;
  open?: string;
}

const list = (value: DataTableFiltersValues[string]): string[] | undefined =>
  Array.isArray(value) && value.length ? value : undefined;

// A list is joined with commas, which a state like `Heating, cooling` can hold
const escapeState = (state: string) =>
  state.replace(/%/g, "%25").replace(/,/g, "%2C");

const unescapeState = (state: string) =>
  state.replace(/%(25|2C)/gi, (match) => (match === "%25" ? "%" : ","));

export const toolsStateParamsFromView = (
  view: ToolsStateView
): ToolsStateQueryParams => {
  const { filters } = view;

  return {
    search: view.search,
    ...floorAreasFilterParams(filters["ha-filter-floor-areas"]),
    device: listFilterIds(filters["ha-filter-devices"]),
    no_device: listFilterNone(filters["ha-filter-devices"]),
    entity: list(filters["ha-filter-entities"]),
    device_class: listFilterIds(filters["ha-filter-device-classes"]),
    no_device_class: listFilterNone(filters["ha-filter-device-classes"]),
    domain: list(filters["ha-filter-integrations"]),
    entity_domain: list(filters["ha-filter-domains"]),
    label: listFilterIds(filters["ha-filter-labels"]),
    no_label: listFilterNone(filters["ha-filter-labels"]),
    state: listFilterIds(filters["ha-filter-states"])?.map(escapeState),
    attribute: attributeFilterText(filters[ATTRIBUTE_FILTER]),
    open: view.open,
  };
};

/** Undefined when the URL has none of the params. */
export const toolsStateViewFromUrl = (
  searchParams: SearchParamsSource
): ToolsStateView | undefined => {
  if (!hasQueryParams(searchParams, toolsStateQueryParamConfig)) {
    return undefined;
  }

  const params = decodeQueryParams(searchParams, toolsStateQueryParamConfig);

  const values = (
    key: (typeof toolsStateQueryParamConfig.list)[number]
  ): string[] => params[key]?.filter(Boolean) ?? [];

  return {
    search: params.search ?? "",
    filters: {
      "ha-filter-floor-areas": floorAreasFilterFromParams(
        values("floor"),
        values("area"),
        params.no_area
      ),
      "ha-filter-devices": listFilterFromParams(
        values("device"),
        params.no_device
      ),
      "ha-filter-entities": list(values("entity")),
      "ha-filter-device-classes": listFilterFromParams(
        values("device_class"),
        params.no_device_class
      ),
      "ha-filter-integrations": list(values("domain")),
      "ha-filter-domains": list(values("entity_domain")),
      "ha-filter-labels": listFilterFromParams(
        values("label"),
        params.no_label
      ),
      "ha-filter-states": list(values("state").map(unescapeState)),
      [ATTRIBUTE_FILTER]: params.attribute ? [params.attribute] : undefined,
    },
    open: params.open,
  };
};
