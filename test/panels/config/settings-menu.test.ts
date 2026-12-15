import { describe, expect, it } from "vitest";
import {
  findSettingsMenuItem,
  isSettingsPath,
} from "../../../src/panels/config/settings-menu";

describe("isSettingsPath", () => {
  it.each([
    "/config",
    "/config/dashboard",
    "/config/integrations",
    "/config/integrations/integration/hue",
    "/config/zha/dashboard",
    "/config/areas/area/kitchen",
  ])("shows the Settings menu on %s", (path) => {
    expect(isSettingsPath(path)).toBe(true);
  });

  it.each([
    "/config/devices/dashboard",
    "/config/automation/edit/1",
    "/config/person",
    "/config/tools/state",
    "/lovelace/0",
  ])("does not show the Settings menu on %s", (path) => {
    expect(isSettingsPath(path)).toBe(false);
  });

  it("matches whole path segments only", () => {
    expect(isSettingsPath("/configuration")).toBe(false);
    expect(isSettingsPath("/config/scenery")).toBe(true);
  });
});

describe("findSettingsMenuItem", () => {
  it.each([
    ["/config/integrations/integration/hue", "/config/integrations"],
    ["/config/application_credentials", "/config/integrations"],
    ["/config/zha/dashboard", "/config/connectivity"],
    ["/config/dhcp", "/config/network"],
    ["/config/lovelace/resources", "/config/lovelace/dashboards"],
    ["/config/backup/settings", "/config/backup"],
  ])("opens %s from %s", (path, itemPath) => {
    expect(findSettingsMenuItem(path)?.path).toBe(itemPath);
  });

  it("has no item for the Settings overview", () => {
    expect(findSettingsMenuItem("/config/dashboard")).toBeUndefined();
  });
});
