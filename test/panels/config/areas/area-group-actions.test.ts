import { nothing } from "lit";
import { describe, expect, it } from "vitest";
import type { AreaRegistryEntry } from "../../../../src/data/area/area_registry";
import { areaGroupActions } from "../../../../src/panels/config/areas/area-group-actions";

const kitchen = { area_id: "kitchen", name: "Kitchen" } as AreaRegistryEntry;
const bedroom = { area_id: "bedroom", name: "Bedroom" } as AreaRegistryEntry;
const areas = { kitchen, bedroom };

describe("areaGroupActions", () => {
  it("returns nothing unless grouped by the area column", () => {
    for (const grouping of [
      undefined,
      "category",
      "floor",
      "integration",
      "localized_platform",
    ]) {
      expect(areaGroupActions(grouping, areas)).toBeUndefined();
    }
  });

  it("renders the menu with the area for a group named after it", () => {
    const render = areaGroupActions("area", areas)!;
    for (const area of [kitchen, bedroom]) {
      const result = render(area.name, []);
      expect(result).not.toBe(nothing);
      expect((result as { values: unknown[] }).values[0]).toBe(area);
    }
  });

  it("renders no menu for the ungrouped or an unknown group", () => {
    const render = areaGroupActions("area", areas)!;
    expect(render("zzzzz_undefined", [])).toBe(nothing);
    expect(render("Garage", [])).toBe(nothing);
  });
});
