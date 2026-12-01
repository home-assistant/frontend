import { describe, expect, it } from "vitest";
import {
  easeInOutCubic,
  partialRoam,
  remainingFraction,
} from "../../../src/components/chart/network-graph-view";

describe("easeInOutCubic", () => {
  it("starts at 0, ends at 1 and passes the middle at 0.5", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
  });

  it("is symmetric and rises", () => {
    let previous = 0;
    for (let t = 0.05; t <= 1; t += 0.05) {
      expect(easeInOutCubic(t)).toBeGreaterThan(previous);
      expect(easeInOutCubic(t) + easeInOutCubic(1 - t)).toBeCloseTo(1);
      previous = easeInOutCubic(t);
    }
  });
});

describe("remainingFraction", () => {
  it("covers the eased part of the way when the target stays", () => {
    let covered = 0;
    let previousEased = 0;
    for (const progress of [0.1, 0.3, 0.6, 0.9, 1]) {
      const eased = easeInOutCubic(progress);
      covered += (1 - covered) * remainingFraction(eased, previousEased);
      previousEased = eased;
      expect(covered).toBeCloseTo(eased);
    }
    expect(covered).toBe(1);
  });

  it("covers the rest once the way is done", () => {
    expect(remainingFraction(1, 1)).toBe(1);
  });
});

describe("partialRoam", () => {
  // A graphRoam pans first and then zooms around the origin
  const applyRoam = (
    point: number,
    roam: { dx: number; zoom?: number; originX: number }
  ) => roam.originX + (point + roam.dx - roam.originX) * (roam.zoom ?? 1);

  it("moves a point that fraction of the way to the origin", () => {
    const roam = { dx: 300, dy: -120, zoom: 2.5, originX: 400, originY: 200 };
    const point = roam.originX - roam.dx;
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      const step = partialRoam(roam, fraction);
      expect(applyRoam(point, step)).toBeCloseTo(
        point + (roam.originX - point) * fraction
      );
    }
  });

  it("zooms that fraction of the way on a log scale", () => {
    const roam = { dx: 0, dy: 0, zoom: 4, originX: 0, originY: 0 };
    expect(partialRoam(roam, 0.5).zoom).toBeCloseTo(2);
  });

  it("is the whole roam at the end", () => {
    const roam = { dx: 10, dy: 20, zoom: 0.5, originX: 3, originY: 4 };
    expect(partialRoam(roam, 1)).toEqual(roam);
  });

  it("only pans without a zoom", () => {
    const step = partialRoam({ dx: 100, dy: 50, originX: 0, originY: 0 }, 0.25);
    expect(step.zoom).toBeUndefined();
    expect(step.dx).toBeCloseTo(25);
    expect(step.dy).toBeCloseTo(12.5);
  });
});
