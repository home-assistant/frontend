import type { Remote } from "comlink";
import { wrap } from "comlink";
import type {
  ClonedDataTableColumnData,
  DataTableRowData,
  SortingDirection,
} from "./ha-data-table";
import type { Api } from "./sort-filter-worker";

type FilterDataType = Api["filterData"];
type FilterDataParamTypes = Parameters<FilterDataType>;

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

export const filterData = (
  data: FilterDataParamTypes[0],
  columns: FilterDataParamTypes[1],
  filter: FilterDataParamTypes[2]
): Promise<ReturnType<FilterDataType>> =>
  getWorker().filterData(data, columns, filter);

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
