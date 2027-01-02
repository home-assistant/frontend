import { expose, transfer } from "comlink";
import type { FuseOptionKey, IFuseOptions } from "fuse.js";
import Fuse from "fuse.js";
import { ipCompare, stringCompare } from "../../common/string/compare";
import { stripDiacritics } from "../../common/string/strip-diacritics";
import type {
  ClonedDataTableColumnData,
  SortingDirection,
} from "./ha-data-table";

// Transferred, so the main thread doesn't have to copy them
const transferIndices = (rows: number[]) => {
  const indices = Uint32Array.from(rows);
  return transfer(indices, [indices.buffer]);
};

/** Where a filterable column gets the value to search. */
export interface FilterKeyConfig {
  key: string;
  filterKey?: string;
}

const normalizeSearchText = (text: string): string =>
  stripDiacritics(text.toLowerCase())
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"');

const getSearchableValue = (value: any, filterKey?: string): string => {
  if (value == null) {
    return "";
  }

  if (filterKey && typeof value === "object" && !Array.isArray(value)) {
    value = value[filterKey];
    if (value == null) {
      return "";
    }
  }

  if (Array.isArray(value)) {
    const stringValues = value
      .filter((item) => item != null && typeof item !== "object")
      .map(String);
    return normalizeSearchText(stringValues.join(" "));
  }

  return normalizeSearchText(String(value));
};

/** Filters rows using exact substring matching (all terms must match). */
const filterDataExact = (
  rows: number[],
  values: any[][],
  filterKeys: FilterKeyConfig[],
  terms: string[]
): number[] => {
  if (terms.length === 1) {
    const term = terms[0];
    return rows.filter((row) =>
      filterKeys.some(({ filterKey }, column) =>
        getSearchableValue(values[column][row], filterKey).includes(term)
      )
    );
  }

  return rows.filter((row) => {
    const searchString = filterKeys
      .map(({ filterKey }, column) =>
        getSearchableValue(values[column][row], filterKey)
      )
      .join(" ");
    return terms.every((term) => searchString.includes(term));
  });
};

const FUZZY_OPTIONS: IFuseOptions<number> = {
  ignoreDiacritics: true,
  isCaseSensitive: false,
  threshold: 0.2, // Stricter than default 0.3
  minMatchCharLength: 2,
  ignoreLocation: true,
  shouldSort: false,
};

interface FuseKeyConfig {
  name: string | string[];
  getFn: (row: number) => string;
}

/** Filters rows using fuzzy matching with Fuse.js (all terms must match). */
const filterDataFuzzy = (
  rows: number[],
  values: any[][],
  filterKeys: FilterKeyConfig[],
  terms: string[]
): number[] => {
  // Build Fuse.js search keys from filter keys
  const fuseKeys: FuseKeyConfig[] = filterKeys.map(
    ({ key, filterKey }, column) => ({
      name: filterKey ? [key, filterKey] : key,
      getFn: (row: number) =>
        getSearchableValue(values[column][row], filterKey),
    })
  );

  // Find minimum term length to adjust minMatchCharLength
  const minTermLength = Math.min(...terms.map((t) => t.length));
  const minMatchCharLength = Math.min(minTermLength, 2);

  const fuse = new Fuse<number>(rows, {
    ...FUZZY_OPTIONS,
    keys: fuseKeys as FuseOptionKey<number>[],
    minMatchCharLength,
  });

  // For single term, simple search
  if (terms.length === 1) {
    return fuse.search(terms[0]).map((r) => r.item);
  }

  // For multiple terms, all must match (AND logic)
  const expression = {
    $and: terms.map((term) => ({
      $or: fuseKeys.map((key) => ({
        $path: Array.isArray(key.name) ? key.name : [key.name],
        $val: term,
      })),
    })),
  };

  return fuse.search(expression).map((r) => r.item);
};

/**
 * Filters rows with exact match priority and fuzzy fallback.
 * - First tries exact substring matching
 * - If exact matches found, returns only those
 * - If no exact matches, falls back to fuzzy search with strict scoring
 *
 * Gets the values of each filterable column, in the order of `filterKeys`, and
 * returns the matching rows as indices into them. Only the values are copied
 * to the worker, not the rows.
 */
const filterRows = (
  values: any[][],
  filterKeys: FilterKeyConfig[],
  filter: string
) => {
  let rows = values[0].map((_, index) => index);

  const normalizedFilter = normalizeSearchText(filter.trim());

  if (normalizedFilter) {
    const terms = normalizedFilter.split(/\s+/);

    // First, try exact substring matching
    const exactMatches = filterDataExact(rows, values, filterKeys, terms);

    // No exact matches, fall back to fuzzy search
    rows = exactMatches.length
      ? exactMatches
      : filterDataFuzzy(rows, values, filterKeys, terms);
  }

  return transferIndices(rows);
};

/**
 * The order of rows by the values they sort by, as indices into them. Only
 * the values are copied to the worker, not the rows.
 */
const sortOrder = (
  values: any[],
  column: ClonedDataTableColumnData,
  direction: SortingDirection,
  language?: string
) => {
  const order = values.map((_, index) => index);
  order.sort((a, b) => {
    let sort = 1;
    if (direction === "desc") {
      sort = -1;
    }

    let valA = values[a];
    let valB = values[b];

    if (column.type === "numeric") {
      valA = valA == null || isNaN(valA) ? undefined : Number(valA);
      valB = valB == null || isNaN(valB) ? undefined : Number(valB);
    } else if (column.type === "ip") {
      return sort * ipCompare(valA, valB);
    } else if (typeof valA === "string" && typeof valB === "string") {
      return sort * stringCompare(valA, valB, language);
    }

    // Ensure "undefined" and "null" are always sorted to the bottom
    if (valA == null && valB != null) {
      return 1;
    }
    if (valB == null && valA != null) {
      return -1;
    }

    if (valA < valB) {
      return sort * -1;
    }
    if (valA > valB) {
      return sort * 1;
    }
    return 0;
  });
  return transferIndices(order);
};

const api = {
  filterRows,
  sortOrder,
};

export type Api = typeof api;

expose(api);
