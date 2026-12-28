import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ClonedDataTableColumnData,
  DataTableRowData,
  SortingDirection,
} from "../../../src/components/data-table/ha-data-table";
import { createRowCompare } from "../../../src/components/data-table/sort-compare";
import { sortData } from "../../../src/components/data-table/sort-filter";

const worker = vi.hoisted(() => ({ sortData: vi.fn() }));

vi.mock("comlink", () => ({ wrap: () => worker }));
vi.stubGlobal("Worker", vi.fn());

beforeEach(() => {
  worker.sortData.mockReset().mockResolvedValue([]);
});

// Rows in the order the table shows them, with equal values where the order
// between them must be kept
const CASES: {
  name: string;
  column: ClonedDataTableColumnData;
  direction: SortingDirection;
  values: unknown[];
}[] = [
  {
    name: "strings by locale, numbers in them by value",
    column: {},
    direction: "asc",
    values: ["äpfel", "Birne 2", "Birne 10", "Birne 10", "zoo"],
  },
  {
    name: "missing values last",
    column: {},
    direction: "asc",
    values: ["a", "b", null, undefined, null],
  },
  {
    name: "missing values last when descending",
    column: {},
    direction: "desc",
    values: ["b", "a", undefined, null],
  },
  {
    name: "numeric columns",
    column: { type: "numeric" },
    direction: "desc",
    values: ["100", 20, 3, 3, "unknown", null],
  },
  {
    name: "ip columns",
    column: { type: "ip" },
    direction: "asc",
    values: ["10.0.0.9", "10.0.0.10", "10.0.0.10", "fe80::1", "fe80::a"],
  },
  {
    name: "valueColumn",
    column: { valueColumn: "other" },
    direction: "asc",
    values: ["a", "b"],
  },
  {
    name: "filterKey",
    column: { filterKey: "label" },
    direction: "asc",
    values: ["a", "b"],
  },
];

const createRows = (column: ClonedDataTableColumnData, values: unknown[]) =>
  values.map((value, index): DataTableRowData => {
    const cell = column.filterKey ? { [column.filterKey]: value } : value;
    return column.valueColumn
      ? { index, [column.valueColumn]: cell, value: -index }
      : { index, value: cell };
  });

describe("sortData", () => {
  it.each(CASES)(
    "only sorts in the worker when rows are out of order: $name",
    async ({ column, direction, values }) => {
      const rows = createRows(column, values);
      const sorted = await sortData(rows, column, direction, "value", "de");

      expect(worker.sortData).not.toHaveBeenCalled();
      expect(sorted).toEqual(rows);
      // The rows kept their place, so the worker would return the same
      expect(
        [...rows].sort(createRowCompare(column, direction, "value", "de"))
      ).toEqual(rows);

      const lastFirst = [rows[rows.length - 1], ...rows.slice(0, -1)];
      await sortData(lastFirst, column, direction, "value", "de");

      expect(worker.sortData).toHaveBeenCalledExactlyOnceWith(
        lastFirst,
        column,
        direction,
        "value",
        "de"
      );
    }
  );

  it("sorts in the worker when only the last row is out of order", async () => {
    const rows = createRows({}, ["b", "c", "d", "a"]);
    await sortData(rows, {}, "asc", "value");
    expect(worker.sortData).toHaveBeenCalledOnce();
  });

  it("returns a new array, so the table renders the rows again", async () => {
    const rows = createRows({}, ["a", "b"]);
    const sorted = await sortData(rows, {}, "asc", "value");
    expect(sorted).not.toBe(rows);
    expect(sorted[0]).toBe(rows[0]);
  });
});
