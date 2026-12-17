import { describe, expect, it } from "vitest";
import {
  LIGHT_FAVORITE_BRIGHTNESS_MIN,
  lightBrightnessToPercent,
} from "../../src/data/light";

describe("lightBrightnessToPercent", () => {
  it("returns undefined when the light reports no brightness", () => {
    expect(lightBrightnessToPercent(undefined)).toBeUndefined();
  });

  it("does not round a dim light down to 0%", () => {
    expect(lightBrightnessToPercent(1)).toBe(LIGHT_FAVORITE_BRIGHTNESS_MIN);
    expect(lightBrightnessToPercent(2)).toBe(LIGHT_FAVORITE_BRIGHTNESS_MIN);
  });

  it("converts full brightness to 100%", () => {
    expect(lightBrightnessToPercent(255)).toBe(100);
  });

  it("returns the same percentage the light was set to with brightness_pct", () => {
    // Home Assistant turns brightness_pct into a 0-255 brightness, so a
    // favorite is only shown as active if the conversion back matches it
    for (let percent = 1; percent <= 100; percent++) {
      const brightness = Math.round((percent / 100) * 255);
      expect(lightBrightnessToPercent(brightness)).toBe(percent);
    }
  });
});
