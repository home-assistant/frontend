import { describe, expect, it } from "vitest";
import { getConnectivityPages } from "../../../../src/panels/config/connectivity/connectivity-pages";
import { configSections } from "../../../../src/panels/config/config-sections";
import type { PanelInfo, Panels } from "../../../../src/types";

const BADGE = "Provided by an integration";

const makePanel = (panel: Partial<PanelInfo>): PanelInfo => ({
  component_name: "custom",
  config: null,
  icon: "mdi:lightbulb-group",
  title: "DALI",
  url_path: "dali",
  config_panel_section: "connectivity",
  ...panel,
});

const panels = (list: PanelInfo[]): Panels =>
  Object.fromEntries(list.map((panel) => [panel.url_path, panel]));

describe("getConnectivityPages", () => {
  const coreCount = configSections.connectivity.length;

  it("keeps core rows first in their hardcoded order", () => {
    const pages = getConnectivityPages(panels([]), "en", BADGE);
    expect(pages).toEqual(configSections.connectivity);
  });

  it("appends a registered connectivity panel with the integration badge", () => {
    const pages = getConnectivityPages(
      panels([makePanel({ config: { description: "DALI lighting bus" } })]),
      "en",
      BADGE
    );
    expect(pages).toHaveLength(coreCount + 1);
    const registered = pages[pages.length - 1];
    expect(registered.path).toBe("/dali");
    expect(registered.name).toBe("DALI");
    expect(registered.icon).toBe("mdi:lightbulb-group");
    expect(registered.description).toBe("DALI lighting bus");
    expect(registered.badge).toBe(BADGE);
  });

  it("ignores panels that did not opt into the connectivity section", () => {
    const pages = getConnectivityPages(
      panels([makePanel({ config_panel_section: undefined })]),
      "en",
      BADGE
    );
    expect(pages).toHaveLength(coreCount);
  });

  it("drops a registered panel whose path collides with a core row", () => {
    const corePath = configSections.connectivity[0].path;
    const pages = getConnectivityPages(
      panels([makePanel({ url_path: corePath.replace(/^\//, "") })]),
      "en",
      BADGE
    );
    expect(pages).toHaveLength(coreCount);
    expect(pages.filter((p) => p.path === corePath)).toHaveLength(1);
  });

  it("sorts registered rows by displayed name, path as tie-breaker", () => {
    const pages = getConnectivityPages(
      panels([
        makePanel({ url_path: "zeta", title: "Zeta" }),
        makePanel({ url_path: "alpha", title: "Alpha" }),
        makePanel({ url_path: "mid-b", title: "Mid" }),
        makePanel({ url_path: "mid-a", title: "Mid" }),
      ]),
      "en",
      BADGE
    );
    expect(pages.slice(coreCount).map((p) => p.path)).toEqual([
      "/alpha",
      "/mid-a",
      "/mid-b",
      "/zeta",
    ]);
  });

  it("marks admin-only registered panels so they can be filtered", () => {
    const pages = getConnectivityPages(
      panels([makePanel({ require_admin: true })]),
      "en",
      BADGE
    );
    expect(pages[pages.length - 1].adminOnly).toBe(true);
  });

  it("falls back to url_path when the panel has no title", () => {
    const pages = getConnectivityPages(
      panels([makePanel({ title: null })]),
      "en",
      BADGE
    );
    expect(pages[pages.length - 1].name).toBe("dali");
  });
});
