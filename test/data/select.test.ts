import { describe, expect, it } from "vitest";
import { getSelectedOption } from "../../src/data/select";
import { createMockEntityState } from "../fixtures/hass";

const select = (state: string, options?: string[]) =>
  createMockEntityState("select.test", state, { options });

describe("getSelectedOption", () => {
  it("returns the state when it is an option", () => {
    expect(getSelectedOption(select("b", ["a", "b"]))).toBe("b");
  });

  it("returns nothing when the state is unknown", () => {
    expect(getSelectedOption(select("unknown", ["a", "b"]))).toBeUndefined();
    expect(getSelectedOption(select("unknown"))).toBeUndefined();
  });

  it("returns unknown when the entity has an option with that name", () => {
    expect(getSelectedOption(select("unknown", ["unknown", "a"]))).toBe(
      "unknown"
    );
  });

  it("keeps the unavailable state", () => {
    expect(getSelectedOption(select("unavailable", ["a", "b"]))).toBe(
      "unavailable"
    );
  });
});
