import { expose } from "comlink";
import { describe, expect, it, vi } from "vitest";
import type { Api } from "../../../src/components/data-table/sort-filter-worker";
import "../../../src/components/data-table/sort-filter-worker";

vi.mock("comlink", () => ({
  expose: vi.fn(),
  transfer: (value: unknown) => value,
}));

const { filterRows, sortOrder } = vi.mocked(expose).mock.calls[0][0] as Api;

describe("numeric sorting", () => {
  it.each([
    { direction: "asc" as const, expected: ["weak", "strong", "zero", "full"] },
    {
      direction: "desc" as const,
      expected: ["full", "zero", "strong", "weak"],
    },
  ])(
    "keeps unknown readings last when sorting $direction",
    ({ direction, expected }) => {
      const rows = [
        { id: "null", value: null },
        { id: "zero", value: 0 },
        { id: "weak", value: -100 },
        { id: "undefined", value: undefined },
        { id: "full", value: "100" },
        { id: "strong", value: -40 },
        { id: "invalid", value: "unknown" },
      ];
      const order = sortOrder(
        rows.map((row) => row.value),
        { type: "numeric" },
        direction
      );
      expect(Array.from(order, (index) => rows[index].id)).toEqual([
        ...expected,
        "null",
        "undefined",
        "invalid",
      ]);
    }
  );
});

describe("sort order", () => {
  it("keeps the order of equal values", () => {
    const values = ["b", "a", "B", "a", "b", null, "a"];
    expect([...sortOrder(values, {}, "asc", "en")]).toEqual([
      1, 3, 6, 0, 4, 2, 5,
    ]);
    expect([...sortOrder(values, {}, "desc", "en")]).toEqual([
      2, 0, 4, 1, 3, 6, 5,
    ]);
  });
});

describe("filter", () => {
  const search = (values: any[][], filter: string, filterKey?: string) => [
    ...filterRows(
      values,
      values.map((_, index) => ({ key: `column${index}`, filterKey })),
      filter
    ),
  ];

  it("only falls back to similar values without an exact match", () => {
    const names = ["Kitchen light", "Kitchne light", "Garage", "kitchen fan"];
    expect(search([names], "kitchen")).toEqual([0, 3]);
    expect(search([names.slice(1, 3)], "kitchen")).toEqual([0]);
    expect(search([names], "doorbell")).toEqual([]);
  });

  it.each([
    ["Let's Encrypt", "Let’s Encrypt", "Lets Encrypt"],
    ["'Hall'", "‘Hall’", "Hall"],
    ['"Kitchen"', "“Kitchen”", "Kitchen"],
  ])(
    "matches straight and curly quotes in %s without ignoring them",
    (straight, curly, unquoted) => {
      const names = [straight, curly, unquoted];
      expect(search([names], straight)).toEqual([0, 1]);
      expect(search([names], curly)).toEqual([0, 1]);
    }
  );

  it("finds each term in any column", () => {
    const columns = [
      ["Lamp", "Lamp", "Fan"],
      ["Kitchen", "Garage", "Kitchen"],
    ];
    expect(search(columns, "kitchen lamp")).toEqual([0]);
    // Misspelled, so both terms are looked up by similarity
    expect(search(columns, "kitchne lamp")).toEqual([0]);
  });

  it.each([
    { name: "diacritics", value: "Büro", filter: "buro" },
    {
      name: "arrays",
      value: ["Energy", null, "Night"],
      filter: "energy night",
    },
    { name: "numbers", value: 1234, filter: "23" },
    { name: "a filterKey", value: { label: "Hue" }, filter: "hue" },
  ])("searches $name", ({ value, filter }) => {
    expect(search([[null, value, undefined]], filter, "label")).toEqual([1]);
  });

  it("keeps all rows for an empty search", () => {
    expect(search([["a", null, "b"]], " ")).toEqual([0, 1, 2]);
  });
});
