import {
  decodeQueryParams,
  hasQueryParams,
  type QueryParamConfig,
  type QueryParamValues,
  type SearchParamsSource,
} from "./query-params";

// `status` adds the ignored and disabled integrations to what is shown.
export const integrationsQueryParamConfig = {
  string: ["search", "sort"],
  list: ["status"],
} as const satisfies QueryParamConfig;

export const integrationQueryParamConfig = {
  string: ["search"],
} as const satisfies QueryParamConfig;

export type IntegrationsQueryParams = QueryParamValues<
  typeof integrationsQueryParamConfig
>;

export type IntegrationsSort = "attention" | "name";

export interface IntegrationsState {
  search: string;
  showIgnored: boolean;
  showDisabled: boolean;
  // Undefined keeps the order picked before
  sort?: IntegrationsSort;
}

export const integrationsQueryParams = (
  state: IntegrationsState
): IntegrationsQueryParams => ({
  search: state.search,
  // The default order needs no param
  sort: state.sort === "name" ? "name" : undefined,
  status: [
    ...(state.showIgnored ? ["ignored"] : []),
    ...(state.showDisabled ? ["disabled"] : []),
  ],
});

// What a link says to show, undefined when it has none of the page's params
// so what was picked before stays. A link replaces the search and the toggles.
export const integrationsLinkFromUrl = (
  searchParams: SearchParamsSource
): IntegrationsState | undefined => {
  if (!hasQueryParams(searchParams, integrationsQueryParamConfig)) {
    return undefined;
  }

  const { search, sort, status } = decodeQueryParams(
    searchParams,
    integrationsQueryParamConfig
  );

  return {
    search: search ?? "",
    showIgnored: !!status?.includes("ignored"),
    showDisabled: !!status?.includes("disabled"),
    sort: sort === "name" || sort === "attention" ? sort : undefined,
  };
};

export const integrationSearchFromUrl = (
  searchParams: SearchParamsSource
): string | undefined => {
  if (!hasQueryParams(searchParams, integrationQueryParamConfig)) {
    return undefined;
  }

  return (
    decodeQueryParams(searchParams, integrationQueryParamConfig).search ?? ""
  );
};
