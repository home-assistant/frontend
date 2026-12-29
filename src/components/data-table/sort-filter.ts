import type { Remote } from "comlink";
import { wrap } from "comlink";
import type {
  ClonedDataTableColumnData,
  DataTableRowData,
  SortableColumnContainer,
  SortingDirection,
} from "./ha-data-table";
import type { Api, FilterKeyConfig } from "./sort-filter-worker";

let worker: Remote<Api> | undefined;

const getWorker = () => {
  if (!worker) {
    worker = wrap(
      new Worker(
        /* webpackChunkName: "sort-filter-worker" */
        new URL("./sort-filter-worker", import.meta.url)
      )
    );
  }
  return worker;
};

export const filterData = async (
  data: DataTableRowData[],
  columns: SortableColumnContainer,
  filter: string
): Promise<DataTableRowData[]> => {
  const filterKeys: FilterKeyConfig[] = Object.entries(columns)
    .filter(([, column]) => column.filterable)
    .map(([key, column]) => ({
      key: column.valueColumn || key,
      filterKey: column.filterKey,
    }));

  // The rows as they are now, as the caller may change its array while the
  // worker filters
  const rows = [...data];

  if (!filterKeys.length) {
    return rows;
  }

  // The worker only gets the values to search, as copying whole rows there
  // and back blocks the main thread. One array per column copies faster than
  // one per row.
  const matches = await getWorker().filterRows(
    filterKeys.map(({ key }) => rows.map((row) => row[key])),
    filterKeys,
    filter
  );
  return Array.from(matches, (index) => rows[index]);
};

export const sortData = async (
  data: DataTableRowData[],
  column: ClonedDataTableColumnData,
  direction: SortingDirection,
  sortColumn: string,
  language?: string
): Promise<DataTableRowData[]> => {
  const key = column.valueColumn || sortColumn;
  const filterKey = column.filterKey;

  // The rows as they are now, as the caller may change its array while the
  // worker sorts
  const rows = [...data];

  // The worker only gets the values to sort by, as copying whole rows there
  // and back blocks the main thread
  const order = await getWorker().sortOrder(
    rows.map((row) => (filterKey ? row[key][filterKey] : row[key])),
    column,
    direction,
    language
  );
  return Array.from(order, (index) => rows[index]);
};
