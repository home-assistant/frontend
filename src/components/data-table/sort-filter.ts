import type { Remote } from "comlink";
import { wrap } from "comlink";
import type {
  ClonedDataTableColumnData,
  DataTableRowData,
  SortingDirection,
} from "./ha-data-table";
import { createSortValue, createValueCompare } from "./sort-compare";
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

interface SortedValues {
  values: unknown[];
  direction: SortingDirection;
  language?: string;
}

// The sort values a column's rows last had in order
const sortedValues = new WeakMap<ClonedDataTableColumnData, SortedValues>();

// Whether the values are in order. Two values that follow each other in
// `known`, values that were in order, are not compared again. Objects are,
// as they can change while staying the same object.
const inOrder = (
  values: unknown[],
  compare: (a: unknown, b: unknown) => number,
  known?: unknown[]
) => {
  // Rows added or removed at the start shift the known values
  let offset = 0;
  if (known?.length && values.length) {
    const added = values.indexOf(known[0]);
    offset = added > 0 ? -added : Math.max(known.indexOf(values[0]), 0);
  }
  for (let i = 1; i < values.length; i++) {
    const a = values[i - 1];
    const b = values[i];
    if (known && typeof a !== "object" && typeof b !== "object") {
      const j = i + offset;
      if (j > 0 && j < known.length && a === known[j - 1] && b === known[j]) {
        continue;
      }
      // One row more or less than before
      if (b === known[j + 1]) {
        offset++;
      } else if (b === known[j - 1]) {
        offset--;
      }
    }
    if (compare(b, a) < 0) {
      return false;
    }
  }
  return true;
};

export const sortData = async (
  data: DataTableRowData[],
  column: ClonedDataTableColumnData,
  direction: SortingDirection,
  sortColumn: string,
  language?: string
): Promise<DataTableRowData[]> => {
  const values = data.map(createSortValue(column, sortColumn));
  const compare = createValueCompare(column, direction, language);
  const last = sortedValues.get(column);

  // Rows in order need no worker, which would block the main thread longer
  // to copy their values than checking them does
  if (
    inOrder(
      values,
      compare,
      last?.direction === direction && last.language === language
        ? last.values
        : undefined
    )
  ) {
    sortedValues.set(column, { values, direction, language });
    // A new array, as when sorted, so the table renders the rows again
    return [...data];
  }
  sortedValues.delete(column);

  // The rows as they are now, as the caller may change its array while the
  // worker sorts
  const rows = [...data];

  // The worker only gets the values to sort by, as copying whole rows there
  // and back blocks the main thread
  const order = await getWorker().sortOrder(
    values,
    column,
    direction,
    language
  );
  const sorted = new Array<DataTableRowData>(order.length);
  for (let i = 0; i < order.length; i++) {
    sorted[i] = rows[order[i]];
  }
  return sorted;
};
