import { describe, expect, it } from "vitest";

import { createQueryString } from "../../../src/common/url/query-params";
import {
  toolsStateParamsFromView,
  toolsStateQueryParamConfig,
  toolsStateViewFromUrl,
  type ToolsStateView,
} from "../../../src/common/url/tools-state-query-params";

const toQueryString = (view: ToolsStateView) =>
  createQueryString(toolsStateParamsFromView(view), toolsStateQueryParamConfig);

describe("tools state query params", () => {
  it("leaves defaults out of the URL", () => {
    expect(toQueryString({ search: "", filters: {} })).toBe("");
  });

  it("round trips the search, filters and open entity", () => {
    const view: ToolsStateView = {
      search: "kitchen",
      filters: {
        "ha-filter-floor-areas": { floors: ["ground"], areas: ["kitchen"] },
        "ha-filter-devices": { ids: ["d1"], none: true },
        "ha-filter-entities": ["light.kitchen_ceiling"],
        "ha-filter-domains": ["light"],
        "ha-filter-integrations": ["hue"],
        "ha-filter-labels": ["lighting"],
        "ha-filter-states": ["on"],
        "tools-state-filter-attribute": ["color_mode:color_temp"],
      },
      open: "light.kitchen_ceiling",
    };

    expect(toolsStateViewFromUrl(toQueryString(view))).toMatchObject(view);
  });

  it("round trips patterns, the sort, the sidebar and the filter pane", () => {
    const view: ToolsStateView = {
      search: "",
      filters: {
        "ha-filter-entities": {
          ids: ["light.lamp"],
          patterns: ["sensor.*energy*"],
        },
        "ha-filter-devices": { ids: [], patterns: ["Washer, dryer"] },
        "ha-filter-states": { ids: ["on"], patterns: ["heat*"] },
        "ha-filter-floor-areas": { patterns: ["kitch*"] },
      },
      open: "light.lamp",
      view: "set-state",
      sort: { column: "entityId", direction: "desc" },
      sidebar: 35,
      showFilters: true,
    };

    expect(toQueryString(view)).toContain("entity_match=sensor.*energy*");
    expect(toolsStateViewFromUrl(toQueryString(view))).toMatchObject(view);
  });

  it("writes the sort direction only when descending, like the data tables", () => {
    expect(
      toQueryString({
        search: "",
        filters: {},
        sort: { column: "name", direction: "asc" },
      })
    ).toBe("sort=name");
    expect(toolsStateViewFromUrl("sort=name")?.sort).toEqual({
      column: "name",
      direction: "asc",
    });
  });

  it("keeps the sidebar's view and width out of the URL while it's closed", () => {
    expect(
      toQueryString({
        search: "",
        filters: {},
        view: "set-state",
        sidebar: 35,
      })
    ).toBe("");
  });

  it("keeps commas and percent signs inside a state", () => {
    const view: ToolsStateView = {
      search: "",
      filters: { "ha-filter-states": ["Heating, cooling", "50%2C", "on"] },
    };

    expect(toolsStateViewFromUrl(toQueryString(view))?.filters).toMatchObject(
      view.filters
    );
    expect(toolsStateViewFromUrl("state=on,off")?.filters).toMatchObject({
      "ha-filter-states": ["on", "off"],
    });
  });

  it("uses the entities table's names for the filters", () => {
    expect(
      toQueryString({
        search: "",
        filters: {
          "ha-filter-integrations": ["hue"],
          "ha-filter-domains": ["light"],
        },
      })
    ).toBe("domain=hue&entity_domain=light");
  });

  it("has no view for a URL without its params", () => {
    expect(toolsStateViewFromUrl("other=1")).toBeUndefined();
  });
});
