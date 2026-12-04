import { describe, expect, it } from "vitest";

import {
  toolsStateParamsFromView,
  toolsStateQueryParamConfig,
  toolsStateViewFromUrl,
  type ToolsStateView,
} from "../../../src/common/url/tools-state-query-params";
import { createQueryString } from "../../../src/common/url/query-params";

const emptyView: ToolsStateView = {
  search: "",
  mode: "targets",
  targets: {},
  sourceFilters: {},
  columnFilters: {},
};

const toQueryString = (view: ToolsStateView) =>
  createQueryString(toolsStateParamsFromView(view), toolsStateQueryParamConfig);

describe("tools state query params", () => {
  it("leaves defaults out of the URL", () => {
    expect(toQueryString(emptyView)).toBe("");
  });

  it("round trips a Targets view", () => {
    const view: ToolsStateView = {
      ...emptyView,
      search: "kitchen",
      targets: { area_id: ["kitchen"], label_id: ["lighting"] },
      sourceFilters: { types: ["light"] },
      open: "light.kitchen_ceiling",
    };

    expect(toolsStateViewFromUrl(toQueryString(view))).toEqual({
      ...view,
      columnFilters: {
        entity: undefined,
        state: undefined,
        device: undefined,
        area: undefined,
        attribute: undefined,
      },
    });
  });

  it("round trips a Columns view, without the targets", () => {
    const view: ToolsStateView = {
      ...emptyView,
      mode: "columns",
      targets: { area_id: ["kitchen"] },
      columnFilters: { entity: "light.*", attribute: "color_mode:color_temp" },
    };

    const queryString = toQueryString(view);

    expect(queryString).toBe(
      "mode=columns&entity_filter=light.*&attribute_filter=color_mode%3Acolor_temp"
    );
    expect(toolsStateViewFromUrl(queryString)?.targets).toEqual({});
    expect(toolsStateViewFromUrl(queryString)?.columnFilters).toMatchObject(
      view.columnFilters
    );
  });

  it("has no view for a URL without its params", () => {
    expect(toolsStateViewFromUrl("other=1")).toBeUndefined();
  });
});
