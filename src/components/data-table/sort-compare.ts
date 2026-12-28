import { ipCompare, stringCompare } from "../../common/string/compare";
import type {
  ClonedDataTableColumnData,
  DataTableRowData,
  SortingDirection,
} from "./ha-data-table";

/** The order of the rows, shared by the sort worker and the main thread. */
export const createRowCompare =
  (
    column: ClonedDataTableColumnData,
    direction: SortingDirection,
    sortColumn: string,
    language?: string
  ) =>
  (a: DataTableRowData, b: DataTableRowData): number => {
    let sort = 1;
    if (direction === "desc") {
      sort = -1;
    }

    let valA = column.filterKey
      ? a[column.valueColumn || sortColumn][column.filterKey]
      : a[column.valueColumn || sortColumn];

    let valB = column.filterKey
      ? b[column.valueColumn || sortColumn][column.filterKey]
      : b[column.valueColumn || sortColumn];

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
