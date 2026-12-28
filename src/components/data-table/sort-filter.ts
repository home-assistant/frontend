import type { Remote } from "comlink";
import { wrap } from "comlink";
import { createRowCompare } from "./sort-compare";
import type { Api } from "./sort-filter-worker";

type FilterDataType = Api["filterData"];
type FilterDataParamTypes = Parameters<FilterDataType>;

type SortDataType = Api["sortData"];
type SortDataParamTypes = Parameters<SortDataType>;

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
  data: SortDataParamTypes[0],
  column: SortDataParamTypes[1],
  direction: SortDataParamTypes[2],
  sortColumn: SortDataParamTypes[3],
  language?: SortDataParamTypes[4]
): Promise<ReturnType<SortDataType>> => {
  // The worker gets and returns a copy of every row, which blocks the main
  // thread longer than checking whether there is anything to sort
  const compare = createRowCompare(column, direction, sortColumn, language);
  if (!data.some((row, i) => i > 0 && compare(row, data[i - 1]) < 0)) {
    // A new array, as from the worker, so the table renders the rows again
    return [...data];
  }
  return getWorker().sortData(data, column, direction, sortColumn, language);
};
