import { expose } from "comlink";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as compareModule from "../../../src/common/string/compare";
import { stringCompare } from "../../../src/common/string/compare";
import type {
  ClonedDataTableColumnData,
  DataTableRowData,
  SortingDirection,
} from "../../../src/components/data-table/ha-data-table";
import { createValueCompare } from "../../../src/components/data-table/sort-compare";
import { sortData } from "../../../src/components/data-table/sort-filter";
import type { Api } from "../../../src/components/data-table/sort-filter-worker";
import "../../../src/components/data-table/sort-filter-worker";

const worker = vi.hoisted(() => ({ sortOrder: vi.fn() }));

vi.mock("comlink", () => ({
  expose: vi.fn(),
  transfer: (value: unknown) => value,
  wrap: () => worker,
}));
vi.mock("../../../src/common/string/compare", async (importOriginal) => {
  const original = await importOriginal<typeof compareModule>();
  return { ...original, stringCompare: vi.fn(original.stringCompare) };
});
vi.stubGlobal("Worker", vi.fn());

// The worker's own sort, without a thread
const { sortOrder } = vi.mocked(expose).mock.calls[0][0] as Api;

beforeEach(() => {
  worker.sortOrder.mockReset().mockImplementation(async (...args) =>
    // @ts-expect-error the parameters of sortOrder
    sortOrder(...args)
  );
  vi.mocked(stringCompare).mockClear();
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

// New rows for the same values, to tell rows from their values
const textRows = (values: unknown[]) =>
  values.map((value, index): DataTableRowData => ({ index, value }));

describe("sortData", () => {
  it.each(CASES)(
    "only sorts in the worker when rows are out of order: $name",
    async ({ column, direction, values }) => {
      const rows = createRows(column, values);
      const sorted = await sortData(rows, column, direction, "value", "de");

      expect(worker.sortOrder).not.toHaveBeenCalled();
      expect(sorted).toEqual(rows);

      // Equal values keep their order, so the first of them moves
      const lastFirst = [rows[rows.length - 1], ...rows.slice(0, -1)];
      const lastFirstValues = [
        values[values.length - 1],
        ...values.slice(0, -1),
      ];
      const compare = createValueCompare(column, direction, "de");
      const expected = lastFirst
        .map((row, index) => ({ row, value: lastFirstValues[index] }))
        .sort((a, b) => compare(a.value, b.value))
        .map(({ row }) => row);

      const resorted = await sortData(
        lastFirst,
        column,
        direction,
        "value",
        "de"
      );

      // Only the values to sort by go to the worker
      expect(worker.sortOrder).toHaveBeenCalledExactlyOnceWith(
        lastFirstValues,
        column,
        direction,
        "de"
      );
      expect(resorted).toEqual(expected);
      resorted.forEach((row, index) => expect(row).toBe(expected[index]));
    }
  );

  it("sorts in the worker when only the last row is out of order", async () => {
    const rows = createRows({}, ["b", "c", "d", "a"]);
    const sorted = await sortData(rows, {}, "asc", "value");
    expect(worker.sortOrder).toHaveBeenCalledOnce();
    expect(sorted).toEqual([rows[3], rows[0], rows[1], rows[2]]);
  });

  it("returns a new array of the same rows, so the table renders them again", async () => {
    const rows = createRows({}, ["a", "b"]);
    const sorted = await sortData(rows, {}, "asc", "value");
    expect(sorted).not.toBe(rows);
    expect(sorted[0]).toBe(rows[0]);

    const reversed = await sortData(rows, {}, "desc", "value");
    expect(reversed).toEqual([rows[1], rows[0]]);
    expect(reversed[0]).toBe(rows[1]);
  });

  it("sorts the rows it got when their array changes while the worker sorts", async () => {
    const rows = createRows({}, ["c", "a", "b"]);
    const [c, a, b] = rows;
    const sorting = sortData(rows, {}, "asc", "value");

    // As a caller that removes from and adds to its own array
    rows.shift();
    rows.push({ index: 3, value: "0" });

    expect(await sorting).toEqual([a, b, c]);
  });
});

describe("sortData for rows that were in order", () => {
  const VALUES = ["a", "b", "c", "d", "e", "f", "g", "h"];

  // How often strings were compared to find `values` in order, after
  // `VALUES` were
  const comparisons = async (
    values: string[],
    direction: SortingDirection = "asc",
    column: ClonedDataTableColumnData = {},
    first: ClonedDataTableColumnData = column
  ) => {
    await sortData(textRows(VALUES), first, "asc", "value", "en");
    vi.mocked(stringCompare).mockClear();
    await sortData(textRows(values), column, direction, "value", "en");
    expect(worker.sortOrder).not.toHaveBeenCalled();
    return vi.mocked(stringCompare).mock.calls.length;
  };

  it("compares every pair of rows it doesn't know", async () => {
    vi.mocked(stringCompare).mockClear();
    await sortData(textRows(VALUES), {}, "asc", "value", "en");
    expect(stringCompare).toHaveBeenCalledTimes(VALUES.length - 1);
  });

  it.each([
    { name: "the same values in new rows", values: VALUES, expected: 0 },
    { name: "a row added at the end", values: [...VALUES, "i"], expected: 1 },
    { name: "a row added at the start", values: ["0", ...VALUES], expected: 1 },
    {
      name: "rows added at the start",
      values: ["0", "1", "2", ...VALUES],
      expected: 3,
    },
    {
      name: "rows added at the start and removed at the end",
      values: ["0", "1", ...VALUES.slice(0, -2)],
      expected: 2,
    },
    { name: "rows removed at the start", values: VALUES.slice(3), expected: 0 },
    {
      name: "a row added in the middle",
      values: [...VALUES.slice(0, 4), "d2", ...VALUES.slice(4)],
      expected: 2,
    },
    {
      name: "a row removed in the middle",
      values: [...VALUES.slice(0, 4), ...VALUES.slice(5)],
      expected: 1,
    },
    {
      name: "a value changed",
      values: [...VALUES.slice(0, 4), "e0", ...VALUES.slice(5)],
      expected: 2,
    },
  ])(
    "only compares around what changed: $name",
    async ({ values, expected }) => {
      expect(await comparisons(values)).toBe(expected);
    }
  );

  it("compares every pair again for another direction", async () => {
    expect(await comparisons(["a", "a", "a"], "desc")).toBe(2);
  });

  it("compares every pair again for another column", async () => {
    expect(await comparisons(VALUES, "asc", {}, {})).toBe(VALUES.length - 1);
  });

  it("sorts known rows that moved", async () => {
    const column = {};
    await sortData(textRows(VALUES), column, "asc", "value", "en");
    const moved = textRows(["a", "c", "b", "d", "e", "f", "g", "h"]);
    const sorted = await sortData(moved, column, "asc", "value", "en");
    expect(worker.sortOrder).toHaveBeenCalledOnce();
    expect(sorted.map((row) => row.value)).toEqual(VALUES);
  });

  it("compares values next to the known ones", async () => {
    const column: ClonedDataTableColumnData = { type: "numeric" };
    await sortData(textRows([1, 2, 3]), column, "asc", "value");

    // A missing value is last, also when it is the same as no known value
    const sorted = await sortData(
      textRows([undefined, 1, 2, 3]),
      column,
      "asc",
      "value"
    );
    expect(worker.sortOrder).toHaveBeenCalledOnce();
    expect(sorted.map((row) => row.value)).toEqual([1, 2, 3, undefined]);

    await sortData(textRows([3, 2, 1]), column, "desc", "value");
    worker.sortOrder.mockClear();
    await sortData(textRows([3, 2, 1, undefined]), column, "desc", "value");
    expect(worker.sortOrder).not.toHaveBeenCalled();
  });

  it("compares objects again, as they can change", async () => {
    const column = {};
    const dates = [new Date(1000), new Date(2000), new Date(3000)];
    await sortData(textRows(dates), column, "asc", "value");
    dates[2].setTime(0);
    const sorted = await sortData(textRows(dates), column, "asc", "value");
    expect(worker.sortOrder).toHaveBeenCalledOnce();
    expect(sorted.map((row) => row.value)).toEqual([
      dates[2],
      dates[0],
      dates[1],
    ]);
  });

  it.each([
    {
      name: "strings",
      column: {} as ClonedDataTableColumnData,
      direction: "asc" as const,
      create: (value: number): unknown => `row ${value}`,
    },
    {
      name: "numbers with missing values, descending",
      column: { type: "numeric" } as ClonedDataTableColumnData,
      direction: "desc" as const,
      create: (value: number): unknown =>
        value % 9 ? value : [null, undefined, "unknown"][value % 3],
    },
  ])(
    "finds the same order as comparing every pair: $name",
    async ({ column, direction, create }) => {
      // A fixed sequence of pseudo random numbers
      let seed = 1;
      const random = (below: number) => {
        seed = (seed * 48271) % 2147483647;
        return seed % below;
      };
      const compare = createValueCompare(column, direction, "en");
      let values = Array.from({ length: 40 }, (_, index) => create(index * 3));
      values.sort(compare);

      for (let round = 0; round < 500; round++) {
        const next = [...values];
        for (let edit = random(3); edit >= 0; edit--) {
          const at = random(next.length + 1);
          const value = create(random(150));
          switch (random(5)) {
            case 0:
              next.splice(at, 0, value);
              break;
            case 1:
              next.splice(at, 1);
              break;
            case 2:
              next.splice(at, 1, value);
              break;
            case 3:
              next.unshift(value);
              next.pop();
              break;
            default:
              // In its place, so rows stay in order more often
              next.push(value);
              next.sort(compare);
          }
        }
        const isSorted = next.every(
          (value, index) => index === 0 || compare(value, next[index - 1]) >= 0
        );
        const expected = next
          .map((value, index) => ({ value, index }))
          .sort((a, b) => compare(a.value, b.value) || a.index - b.index)
          .map(({ value }) => value);
        worker.sortOrder.mockClear();
        // eslint-disable-next-line no-await-in-loop
        const sorted = await sortData(
          textRows(next),
          column,
          direction,
          "value",
          "en"
        );

        expect(worker.sortOrder.mock.calls.length).toBe(isSorted ? 0 : 1);
        values = sorted.map((row) => row.value);
        expect(values).toEqual(expected);
      }
    }
  );
});
