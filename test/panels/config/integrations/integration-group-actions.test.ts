import { nothing } from "lit";
import { describe, expect, it } from "vitest";
import { integrationGroupActions } from "../../../../src/panels/config/integrations/integration-group-actions";

interface Row {
  integration: unknown;
  domains: string[];
}

const rowDomains = (row: Row) => row.domains;

const rows: Row[] = [
  { integration: "Hue", domains: ["hue"] },
  { integration: "Hue", domains: ["hue"] },
  // A device with two config entries of one integration
  { integration: "Z-Wave", domains: ["zwave_js", "zwave_js"] },
  // A device with config entries of two integrations is its own group
  { integration: "Hue, Sonos", domains: ["hue", "sonos"] },
  // Two integrations with the same title
  { integration: "Shared title", domains: ["custom_a"] },
  { integration: "Shared title", domains: ["custom_b"] },
  // Rows of no integration
  { integration: "No integration", domains: [] },
  { integration: "No integration", domains: [] },
  // Rows without a group name are ignored
  { integration: undefined, domains: ["ignored"] },
  { integration: 5, domains: ["ignored"] },
];

describe("integrationGroupActions", () => {
  it("returns nothing unless grouped by the integration column", () => {
    for (const grouping of [undefined, "area", "floor", "status", "domain"]) {
      expect(
        integrationGroupActions(grouping, "integration", rows, rowDomains)
      ).toBeUndefined();
    }
  });

  it("renders the menu with the domain for a group of one integration", () => {
    const render = integrationGroupActions(
      "integration",
      "integration",
      rows,
      rowDomains
    )!;
    for (const [group, domain] of [
      ["Hue", "hue"],
      ["Z-Wave", "zwave_js"],
    ]) {
      const result = render(group);
      expect(result).not.toBe(nothing);
      expect((result as { values: unknown[] }).values).toEqual([domain, group]);
    }
  });

  it("renders no menu for groups of no, several or unknown integrations", () => {
    const render = integrationGroupActions(
      "integration",
      "integration",
      rows,
      rowDomains
    )!;
    expect(render("No integration")).toBe(nothing);
    expect(render("Hue, Sonos")).toBe(nothing);
    expect(render("Shared title")).toBe(nothing);
    expect(render("Unknown")).toBe(nothing);
    expect(render("undefined")).toBe(nothing);
    expect(render("5")).toBe(nothing);
  });
});
