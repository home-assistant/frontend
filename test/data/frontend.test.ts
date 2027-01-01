import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getLegacySidebarSetting } from "../../src/data/frontend";
import { FallbackStorage } from "../test_helper/local-storage-fallback";

describe("getLegacySidebarSetting", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", new FallbackStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("returns undefined when the key is not set", () => {
    expect(getLegacySidebarSetting("sidebarHiddenPanels")).toBeUndefined();
  });

  test("returns the stored list", () => {
    localStorage.setItem("sidebarHiddenPanels", '["energy","logbook"]');
    expect(getLegacySidebarSetting("sidebarHiddenPanels")).toEqual([
      "energy",
      "logbook",
    ]);
  });

  test("returns an empty list when the value is not JSON", () => {
    localStorage.setItem("sidebarPanelOrder", "energy,logbook");
    expect(getLegacySidebarSetting("sidebarPanelOrder")).toEqual([]);
  });

  test("returns an empty list when the value is not a list", () => {
    localStorage.setItem("sidebarPanelOrder", '{"energy":true}');
    expect(getLegacySidebarSetting("sidebarPanelOrder")).toEqual([]);
  });
});
