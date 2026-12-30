import type { HassConfig } from "home-assistant-js-websocket";
import { describe, it, expect } from "vitest";
import {
  canShowPage,
  isLoadedIntegration,
  isCore,
} from "../../../src/common/config/can_show_page";
import type { PageNavigation } from "../../../src/layouts/hass-tabs-subpage";

describe("canShowPage", () => {
  it("should return true if the page can be shown", () => {
    const config = {
      components: ["test_component"],
    } as unknown as HassConfig;
    const page = {
      component: "test_component",
      core: true,
    } as unknown as PageNavigation;
    expect(canShowPage(config, {}, page)).toBe(true);
  });

  it("should return false if the page cannot be shown", () => {
    const config = {
      components: ["test_component"],
    } as unknown as HassConfig;
    const page = {
      component: "other_component",
      core: false,
    } as unknown as PageNavigation;
    expect(canShowPage(config, {}, page)).toBe(false);
  });
});

describe("isLoadedIntegration", () => {
  it("should return true if the integration is loaded", () => {
    const config = {
      components: ["test_component"],
    } as unknown as HassConfig;
    const page = { component: "test_component" } as unknown as PageNavigation;
    expect(isLoadedIntegration(config, page)).toBe(true);
  });

  it("should return false if the integration is not loaded", () => {
    const config = {
      components: ["test_component"],
    } as unknown as HassConfig;
    const page = { component: "other_component" } as unknown as PageNavigation;
    expect(isLoadedIntegration(config, page)).toBe(false);
  });
});

describe("isCore", () => {
  it("should return true if the page is core", () => {
    const page = { core: true } as unknown as PageNavigation;
    expect(isCore(page)).toBe(true);
  });

  it("should return false if the page is not core", () => {
    const page = { core: false } as unknown as PageNavigation;
    expect(isCore(page)).toBe(false);
  });
});
