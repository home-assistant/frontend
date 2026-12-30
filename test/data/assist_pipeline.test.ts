import { describe, expect, it } from "vitest";
import { isAssistGreetingValid } from "../../src/data/assist_pipeline";

describe("isAssistGreetingValid", () => {
  it.each([undefined, null, "", "   "])(
    "allows an optional greeting (%s)",
    (value) => {
      expect(isAssistGreetingValid(value)).toBe(true);
    }
  );

  it.each([
    ["a".repeat(255), true],
    ["a".repeat(256), false],
    ["  " + "a".repeat(255) + "  ", true],
    ["  " + "a".repeat(256) + "  ", false],
    ["😀".repeat(255), true],
    ["😀".repeat(256), false],
  ])("counts Unicode code points after trimming", (value, valid) => {
    expect(isAssistGreetingValid(value)).toBe(valid);
  });
});
