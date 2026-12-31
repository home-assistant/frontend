import { expose } from "comlink";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DataTableRowData } from "../../../src/components/data-table/ha-data-table";
import {
  filterData,
  sortData,
} from "../../../src/components/data-table/sort-filter";
import type { Api } from "../../../src/components/data-table/sort-filter-worker";
import "../../../src/components/data-table/sort-filter-worker";

const worker = vi.hoisted(() => ({
  filterRows: vi.fn(),
  sortOrder: vi.fn(),
}));

vi.mock("comlink", () => ({
  expose: vi.fn(),
  transfer: (value: unknown) => value,
  wrap: () => worker,
}));

const threads: FakeWorker[] = [];

class FakeWorker extends EventTarget {
  terminate = vi.fn();

  constructor() {
    super();
    threads.push(this);
  }
}
vi.stubGlobal("Worker", FakeWorker);

// The worker's own functions, without a thread
const { filterRows, sortOrder } = vi.mocked(expose).mock.calls[0][0] as Api;

beforeEach(() => {
  worker.filterRows
    .mockReset()
    .mockImplementation(async (...args: Parameters<typeof filterRows>) =>
      filterRows(...args)
    );
  worker.sortOrder
    .mockReset()
    .mockImplementation(async (...args: Parameters<typeof sortOrder>) =>
      sortOrder(...args)
    );
});

describe("sortData", () => {
  it.each([
    {
      name: "own key",
      column: {},
      cell: (value: string): DataTableRowData => ({ value }),
    },
    {
      name: "valueColumn",
      column: { valueColumn: "other" },
      cell: (value: string): DataTableRowData => ({ value: "x", other: value }),
    },
    {
      name: "filterKey",
      column: { filterKey: "label" },
      cell: (value: string): DataTableRowData => ({ value: { label: value } }),
    },
  ])(
    "sends only the values and orders the rows themselves: $name",
    async ({ column, cell }) => {
      const [c, a, b, a2] = ["c", "a", "b", "a"].map((value) => cell(value));
      const sorted = await sortData([c, a, b, a2], column, "asc", "value");

      expect(worker.sortOrder).toHaveBeenCalledExactlyOnceWith(
        ["c", "a", "b", "a"],
        column,
        "asc",
        undefined
      );
      expect(sorted).toHaveLength(4);
      [a, a2, b, c].forEach((row, index) => expect(sorted[index]).toBe(row));
    }
  );

  it("sorts the rows it got when their array changes while the worker sorts", async () => {
    const [c, a, b] = ["c", "a", "b"].map((value) => ({ value }));
    const rows = [c, a, b];
    const sorting = sortData(rows, {}, "asc", "value");

    rows.shift();
    rows.push({ value: "0" });

    expect(await sorting).toEqual([a, b, c]);
  });
});

describe("filterData", () => {
  const columns = {
    name: { filterable: true },
    shown: { filterable: true, valueColumn: "other" },
    device: { filterable: true, filterKey: "label" },
    state: {},
  };
  const row = (name: string): DataTableRowData => ({
    name,
    shown: "x",
    other: `${name} other`,
    device: { label: "lamp" },
    state: { big: "object" },
  });

  it("sends only the values to search and picks the rows themselves", async () => {
    const [a, b, a2] = ["a1", "b", "a2"].map(row);
    const filtered = await filterData([a, b, a2], columns, "a1 lamp");

    expect(worker.filterRows).toHaveBeenCalledExactlyOnceWith(
      [
        ["a1", "b", "a2"],
        ["a1 other", "b other", "a2 other"],
        [{ label: "lamp" }, { label: "lamp" }, { label: "lamp" }],
      ],
      [
        { key: "name", filterKey: undefined },
        { key: "other", filterKey: undefined },
        { key: "device", filterKey: "label" },
      ],
      "a1 lamp"
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toBe(a);
  });

  it("filters the rows it got when their array changes while the worker filters", async () => {
    const [a, b, a2] = ["a1", "b", "a2"].map((name) => ({ name }));
    const rows = [a, b, a2];
    const filtering = filterData(rows, { name: { filterable: true } }, "a");

    rows.shift();
    rows.push({ name: "a3" });

    expect(await filtering).toEqual([a, a2]);
  });

  it("keeps all rows without filterable columns", async () => {
    const rows = [{ name: "a" }, { name: "b" }];
    expect(await filterData(rows, { name: {} }, "a")).toEqual(rows);
  });
});

it("rejects waiting calls when the worker fails and then uses a new one", async () => {
  const rows = [{ name: "b" }, { name: "a" }];
  const columns = { name: { filterable: true } };
  worker.filterRows.mockReturnValueOnce(Promise.race([]));
  worker.sortOrder.mockReturnValueOnce(Promise.race([]));
  const calls = Promise.allSettled([
    filterData(rows, columns, "a"),
    sortData(rows, {}, "asc", "name"),
  ]);
  const count = threads.length;
  const broken = threads[count - 1];
  broken.dispatchEvent(new Event("error"));

  expect((await calls).map(({ status }) => status)).toEqual([
    "rejected",
    "rejected",
  ]);
  expect(broken.terminate).toHaveBeenCalledOnce();

  expect(await filterData(rows, columns, "a")).toEqual([rows[1]]);
  expect(threads).toHaveLength(count + 1);
});
