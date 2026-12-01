import { describe, expect, it } from "vitest";
import {
  fadedStyle,
  styleFade,
} from "../../../src/components/chart/network-style-fade-controller";

describe("fadedStyle", () => {
  it("takes the faded properties with their defaults", () => {
    expect(fadedStyle({ fill: "#fff", stroke: "#000", text: "x" })).toEqual({
      opacity: 1,
      fill: "#fff",
      stroke: "#000",
      lineWidth: 0,
    });
  });
});

describe("styleFade", () => {
  const style = {
    opacity: 1,
    fill: "#ff0000",
    stroke: "none",
    lineWidth: 0,
  };

  it("is undefined when nothing changes", () => {
    expect(styleFade(style, { ...style })).toBeUndefined();
  });

  it("fades only the changed properties", () => {
    expect(styleFade(style, { ...style, opacity: 0.2 })).toEqual({
      from: { opacity: 1 },
      to: { opacity: 0.2 },
      final: undefined,
    });
  });

  it("grows a new border out of the fill", () => {
    expect(
      styleFade(style, { ...style, stroke: "#0000ff", lineWidth: 3 })
    ).toEqual({
      from: { stroke: "#ff0000", lineWidth: 0 },
      to: { stroke: "#0000ff", lineWidth: 3 },
      final: undefined,
    });
  });

  it("keeps the color of a border that thins out", () => {
    expect(
      styleFade({ ...style, stroke: "#0000ff", lineWidth: 3 }, style)
    ).toEqual({
      from: { stroke: "#0000ff", lineWidth: 3 },
      to: { lineWidth: 0 },
      final: { stroke: "none" },
    });
  });

  it("skips gradients and values of another type", () => {
    const gradient = { type: "linear", colorStops: [] };
    expect(
      styleFade({ ...style, fill: gradient }, { ...style, fill: "#00ff00" })
    ).toBeUndefined();
    expect(
      styleFade(
        { ...style, fill: gradient },
        { ...style, fill: { ...gradient } }
      )
    ).toBeUndefined();
  });
});
