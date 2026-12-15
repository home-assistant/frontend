import { describe, expect, it } from "vitest";
import {
  confirmationDuration,
  navigationProgress,
} from "../../../src/panels/lovelace/navigation-feedback";

describe("Temporary dashboard navigation", () => {
  it("opens monotonically, without overshooting the real target", () => {
    let prior = navigationProgress(0, true);
    expect(prior).toBe(0);
    for (let i = 1; i <= 100; i++) {
      const value = navigationProgress(i / 100, true);
      expect(value).toBeGreaterThanOrEqual(prior);
      expect(value).toBeLessThanOrEqual(1);
      prior = value;
    }
    expect(prior).toBe(1);
  });
  it("returns with a single small settle and never exposes a gap", () => {
    expect(navigationProgress(0, false)).toBe(1);
    expect(navigationProgress(1, false)).toBeCloseTo(0);
    let peaks = 0;
    for (let i = 1; i < 400; i++) {
      const value = navigationProgress(i / 400, false);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(i >= 300 ? 0.045 : 1);
      if (
        value > navigationProgress((i - 1) / 400, false) &&
        value > navigationProgress((i + 1) / 400, false)
      ) {
        peaks++;
      }
    }
    expect(peaks).toBe(1);
  });
  it("adds capped reading time for longer titles and counts Unicode code points", () => {
    expect(confirmationDuration("Kitchen")).toBe(1500);
    expect(confirmationDuration("🏡".repeat(16))).toBe(1500);
    expect(confirmationDuration("ب".repeat(17))).toBe(1555);
    expect(confirmationDuration("庭".repeat(100))).toBe(4000);
  });
});
