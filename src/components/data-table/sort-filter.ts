import type { Remote } from "comlink";
import { wrap } from "comlink";
import type {
  ClonedDataTableColumnData,
  DataTableRowData,
  SortableColumnContainer,
  SortingDirection,
} from "./ha-data-table";
import type { Api, FilterKeyConfig } from "./sort-filter-worker";

let current: { worker: Worker; api: Remote<Api> } | undefined;

const getWorker = () => {
  if (!current) {
    const worker = new Worker(
      /* webpackChunkName: "sort-filter-worker" */
      new URL("./sort-filter-worker", import.meta.url)
    );
    current = { worker, api: wrap<Api>(worker) };
  }
  return current;
};

// Comlink only listens for messages, so a call to a worker that fails to load
// would never settle
const callWorker = async <T>(
  call: (api: Remote<Api>) => Promise<T>
): Promise<T> => {
  const used = getWorker();
  let onError!: (ev: ErrorEvent) => void;
  const failed = new Promise<never>((_resolve, reject) => {
    onError = (ev) => {
      if (current === used) {
        current = undefined;
        used.worker.terminate();
      }
      reject(new Error(ev.message || "The sort and filter worker failed"));
    };
  });
  used.worker.addEventListener("error", onError);
  try {
    return await Promise.race([call(used.api), failed]);
  } finally {
    used.worker.removeEventListener("error", onError);
  }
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
  const matches = await callWorker((api) =>
    api.filterRows(
      filterKeys.map(({ key }) => rows.map((row) => row[key])),
      filterKeys,
      filter
    )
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
  const order = await callWorker((api) =>
    api.sortOrder(
      rows.map((row) => (filterKey ? row[key][filterKey] : row[key])),
      column,
      direction,
      language
    )
  );
  return Array.from(order, (index) => rows[index]);
};
