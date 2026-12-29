import { ipCompare, stringCompare } from "../../common/string/compare";
import type {
  ClonedDataTableColumnData,
  DataTableRowData,
  SortingDirection,
} from "./ha-data-table";

/** The value of a row that its column sorts by. */
export const createSortValue = (
  column: ClonedDataTableColumnData,
  sortColumn: string
): ((row: DataTableRowData) => any) => {
  const key = column.valueColumn || sortColumn;
  const filterKey = column.filterKey;
  return filterKey ? (row) => row[key][filterKey] : (row) => row[key];
};

/** The order of two sort values, shared by the sort worker and the main thread. */
export const createValueCompare =
  (
    column: ClonedDataTableColumnData,
    direction: SortingDirection,
    language?: string
  ) =>
  (valA: any, valB: any): number => {
    let sort = 1;
    if (direction === "desc") {
      sort = -1;
    }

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
  };
