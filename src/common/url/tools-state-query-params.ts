import type { SortingDirection } from "../../components/data-table/ha-data-table";
import type {
  DataTableFiltersValue,
  DataTableFiltersValues,
  FloorAreasFilterValue,
  ListFilterValue,
} from "../../data/data_table_filters";
import { listFilterValue } from "../../data/data_table_filters";
import {
  ATTRIBUTE_FILTER,
  attributeFilterText,
} from "../../panels/config/tools/state/tools-state-filter";
import {
  floorAreasFilterFromParams,
  floorAreasFilterParams,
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
// the same on both. A `_match` param holds a filter's patterns.
export const toolsStateQueryParamConfig = {
  string: [
    "search",
    "attribute",
    "open",
    "view",
    "sort",
    "direction",
    "sidebar",
  ],
  list: [
    "floor",
    "area",
    "area_match",
    "device",
    "device_match",
    "entity",
    "entity_match",
    "device_class",
    "device_class_match",
    "domain",
    "domain_match",
    "entity_domain",
    "entity_domain_match",
    "label",
    "label_match",
    "state",
    "state_match",
  ],
  boolean: [
    { key: "no_area", trueValue: "1" },
    { key: "no_device", trueValue: "1" },
    { key: "no_device_class", trueValue: "1" },
    { key: "no_label", trueValue: "1" },
    { key: "filters", trueValue: "1" },
  ],
} as const satisfies QueryParamConfig;

export type ToolsStateQueryParams = QueryParamValues<
  typeof toolsStateQueryParamConfig
>;

export type ToolsStateSidebarView = "details" | "set-state";

export interface ToolsStateSort {
  column?: string;
  direction: SortingDirection;
}

/** What a link or the stored state shows: everything but column choices. */
export interface ToolsStateView {
  search: string;
  filters: DataTableFiltersValues;
  /** The entity open in the sidebar */
  open?: string;
  view?: ToolsStateSidebarView;
  sort?: ToolsStateSort;
  /** The sidebar's width, in percent of the space beside the filters */
  sidebar?: number;
  showFilters?: boolean;
}

const nonEmpty = (values: string[] | undefined) =>
  values?.length ? values : undefined;

const patterns = (value: DataTableFiltersValue): string[] | undefined =>
  nonEmpty(listFilterValue(value)?.patterns);

// A list is joined with commas, which a state like `Heating, cooling` or a
// pattern can hold
const escapeItem = (item: string) =>
  item.replace(/%/g, "%25").replace(/,/g, "%2C");

const unescapeItem = (item: string) =>
  item.replace(/%(25|2C)/gi, (match) => (match === "%25" ? "%" : ","));

/** Without "No …" or patterns it's a plain list, as the filters send it. */
const listFilterFromUrl = (
  ids: string[],
  none: boolean | undefined,
  matches: string[]
): ListFilterValue | string[] | undefined => {
  if (!none && !matches.length) {
    return ids.length ? ids : undefined;
  }

  const value: ListFilterValue = { ids };

  if (none) {
    value.none = true;
  }

  if (matches.length) {
    value.patterns = matches;
  }

  return value;
};

// Areas can also hold patterns, which the shared params leave out
const floorAreasFromUrl = (
  value: FloorAreasFilterValue | undefined,
  matches: string[]
): FloorAreasFilterValue | undefined =>
  matches.length ? { ...value, patterns: matches } : value;

export const toolsStateParamsFromView = (
  view: ToolsStateView
): ToolsStateQueryParams => {
  const { filters } = view;

  return {
    search: view.search,
    ...floorAreasFilterParams(filters["ha-filter-floor-areas"]),
    area_match: patterns(filters["ha-filter-floor-areas"])?.map(escapeItem),
    device: listFilterIds(filters["ha-filter-devices"]),
    device_match: patterns(filters["ha-filter-devices"])?.map(escapeItem),
    no_device: listFilterNone(filters["ha-filter-devices"]),
    entity: nonEmpty(listFilterIds(filters["ha-filter-entities"])),
    entity_match: patterns(filters["ha-filter-entities"])?.map(escapeItem),
    device_class: listFilterIds(filters["ha-filter-device-classes"]),
    device_class_match: patterns(filters["ha-filter-device-classes"])?.map(
      escapeItem
    ),
    no_device_class: listFilterNone(filters["ha-filter-device-classes"]),
    domain: nonEmpty(listFilterIds(filters["ha-filter-integrations"])),
    domain_match: patterns(filters["ha-filter-integrations"])?.map(escapeItem),
    entity_domain: nonEmpty(listFilterIds(filters["ha-filter-domains"])),
    entity_domain_match: patterns(filters["ha-filter-domains"])?.map(
      escapeItem
    ),
    label: listFilterIds(filters["ha-filter-labels"]),
    label_match: patterns(filters["ha-filter-labels"])?.map(escapeItem),
    no_label: listFilterNone(filters["ha-filter-labels"]),
    state: listFilterIds(filters["ha-filter-states"])?.map(escapeItem),
    state_match: patterns(filters["ha-filter-states"])?.map(escapeItem),
    attribute: attributeFilterText(filters[ATTRIBUTE_FILTER]),
    open: view.open,
    view: view.open && view.view === "set-state" ? "set_state" : undefined,
    // As in the data tables, ascending is the default direction
    sort: view.sort?.direction ? view.sort.column : undefined,
    direction: view.sort?.direction === "desc" ? "desc" : undefined,
    sidebar:
      view.open && view.sidebar !== undefined
        ? String(Math.round(view.sidebar))
        : undefined,
    filters: view.showFilters,
  };
};

const parseSort = (
  column: string | undefined,
  direction: string | undefined
): ToolsStateSort | undefined =>
  column
    ? { column, direction: direction === "desc" ? "desc" : "asc" }
    : undefined;

const parseSidebar = (value: string | undefined): number | undefined => {
  const width = value ? Number(value) : NaN;

  return width >= 10 && width <= 90 ? width : undefined;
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
  ): string[] => params[key]?.filter(Boolean).map(unescapeItem) ?? [];

  return {
    search: params.search ?? "",
    filters: {
      "ha-filter-floor-areas": floorAreasFromUrl(
        floorAreasFilterFromParams(
          values("floor"),
          values("area"),
          params.no_area
        ),
        values("area_match")
      ),
      "ha-filter-devices": listFilterFromUrl(
        values("device"),
        params.no_device,
        values("device_match")
      ),
      "ha-filter-entities": listFilterFromUrl(
        values("entity"),
        false,
        values("entity_match")
      ),
      "ha-filter-device-classes": listFilterFromUrl(
        values("device_class"),
        params.no_device_class,
        values("device_class_match")
      ),
      "ha-filter-integrations": listFilterFromUrl(
        values("domain"),
        false,
        values("domain_match")
      ),
      "ha-filter-domains": listFilterFromUrl(
        values("entity_domain"),
        false,
        values("entity_domain_match")
      ),
      "ha-filter-labels": listFilterFromUrl(
        values("label"),
        params.no_label,
        values("label_match")
      ),
      "ha-filter-states": listFilterFromUrl(
        values("state"),
        false,
        values("state_match")
      ),
      [ATTRIBUTE_FILTER]: params.attribute ? [params.attribute] : undefined,
    },
    open: params.open,
    view: params.view === "set_state" ? "set-state" : undefined,
    sort: parseSort(params.sort, params.direction),
    sidebar: parseSidebar(params.sidebar),
    showFilters: params.filters,
  };
};
