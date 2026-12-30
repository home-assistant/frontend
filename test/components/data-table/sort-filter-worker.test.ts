import { expose } from "comlink";
import { describe, expect, it, vi } from "vitest";
import type { Api } from "../../../src/components/data-table/sort-filter-worker";
import "../../../src/components/data-table/sort-filter-worker";

vi.mock("comlink", () => ({
  expose: vi.fn(),
  transfer: (value: unknown) => value,
}));

const { sortOrder } = vi.mocked(expose).mock.calls[0][0] as Api;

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
