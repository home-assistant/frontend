import { describe, expect, it } from "vitest";
import {
  navigationLayout,
  navigationMetrics,
} from "../../../../src/data/lovelace/config/navigation";

describe("Lovelace dashboard navigation", () => {
  it("preserves the existing rendering path by default", () => {
    expect(navigationMetrics()).toBeUndefined();
    expect(navigationMetrics("small")).toBeUndefined();
  });

  it.each([
    ["medium", 1.25, 68, 64, 32, 17.5, 3, 16, 8],
    ["large", 1.5, 96, 80, 40, 21, 4, 24, 12],
  ] as const)(
    "coordinates the %s targets and their contents",
    (
      name,
      scale,
      width,
      height,
      icon,
      label,
      indicator,
      paddingInline,
      paddingBlock
    ) => {
      expect(navigationMetrics(name)).toEqual({
        scale,
        width,
        height,
        icon,
        label,
        indicator,
        paddingInline,
        paddingBlock,
        action: height,
      });
    }
  );

  it.each(["medium", "large"] as const)(
    "moves actions before splitting the %s toolbar and never reduces the targets",
    (size) => {
      const metrics = navigationMetrics(size)!;
      const original = { ...metrics };
      const { width, action } = metrics;
      const layout = (available: number) =>
        navigationLayout(metrics, available, 5);
      expect(layout(width + 7 * action)).toEqual({
        compact: false,
        separate: false,
      });
      expect(layout(width + 7 * action - 1)).toEqual({
        compact: true,
        separate: false,
      });
      expect(layout(width + 4 * action)).toEqual({
        compact: true,
        separate: false,
      });
      expect(layout(width + 4 * action - 1)).toEqual({
        compact: true,
        separate: true,
      });
      expect(layout(0)).toEqual({ compact: true, separate: true });
      expect(metrics).toEqual(original);
    }
  );
});
