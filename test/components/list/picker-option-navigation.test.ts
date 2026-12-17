import { describe, expect, it } from "vitest";
import { initialOptionIndex } from "../../../src/components/list/picker-option-navigation";

describe("initialOptionIndex", () => {
  interface Row {
    id: string;
    disabled?: boolean;
  }
  const rows: (Row | string)[] = [
    "Section",
    { id: "disabled", disabled: true },
    { id: "first" },
    { id: "last" },
    { id: "disabled-last", disabled: true },
  ];
  const enabled = (row: Row) => !row.disabled;

  it("starts at the first or last enabled option when nothing is selected", () => {
    expect(initialOptionIndex(rows, enabled, undefined, "next")).toBe(2);
    expect(initialOptionIndex(rows, enabled, undefined, "previous")).toBe(3);
  });

  it("starts at the selected option in either direction if it is enabled", () => {
    expect(initialOptionIndex(rows, enabled, "first", "previous")).toBe(2);
    expect(initialOptionIndex(rows, enabled, "last", "next")).toBe(3);
    expect(initialOptionIndex(rows, enabled, "disabled", "previous")).toBe(3);
  });

  it("returns no index when all rows are disabled or are headings", () => {
    expect(
      initialOptionIndex(["Section", rows[1]], enabled, undefined, "previous")
    ).toBe(-1);
    expect(initialOptionIndex([], enabled, undefined, "next")).toBe(-1);
  });
});
