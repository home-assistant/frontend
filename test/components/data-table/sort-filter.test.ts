import { expose } from "comlink";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DataTableRowData } from "../../../src/components/data-table/ha-data-table";
import { sortData } from "../../../src/components/data-table/sort-filter";
import type { Api } from "../../../src/components/data-table/sort-filter-worker";
import "../../../src/components/data-table/sort-filter-worker";

const worker = vi.hoisted(() => ({ sortOrder: vi.fn() }));

vi.mock("comlink", () => ({
  expose: vi.fn(),
  transfer: (value: unknown) => value,
  wrap: () => worker,
}));
vi.stubGlobal("Worker", vi.fn());

// The worker's own sort, without a thread
const { sortOrder } = vi.mocked(expose).mock.calls[0][0] as Api;

beforeEach(() => {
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
