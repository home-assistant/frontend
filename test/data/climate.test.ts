import { describe, expect, it } from "vitest";
import { pushTargetTemperature } from "../../src/data/climate";

const range = { low: 20, high: 24 };

describe("pushTargetTemperature", () => {
  it("only changes the set target while the range stays in order", () => {
    expect(pushTargetTemperature(range, "low", 22)).toEqual({ low: 22 });
    expect(pushTargetTemperature(range, "high", 24)).toEqual({ high: 24 });
    expect(pushTargetTemperature(range, "low", 24)).toEqual({ low: 24 });
  });

  it("pushes high up when low passes it", () => {
    expect(pushTargetTemperature(range, "low", 26)).toEqual({
      low: 26,
      high: 26,
    });
  });

  it("pushes low down when high passes it", () => {
    expect(pushTargetTemperature(range, "high", 18)).toEqual({
      low: 18,
      high: 18,
    });
  });

  it("sets a single target as is", () => {
    expect(pushTargetTemperature({ value: 21 }, "value", 30)).toEqual({
      value: 30,
    });
  });
});
