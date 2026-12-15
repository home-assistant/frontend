import type { HassConfig } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import {
  computeNavigationDestinations,
  computePinIds,
  DEFAULT_PINS,
  findActiveDestination,
  resolvePins,
} from "../../src/data/navigation";
import type { FrontendLocaleData } from "../../src/data/translation";
import type { Panels, PanelInfo } from "../../src/types";

const locale = { language: "en" } as FrontendLocaleData;

const localize = ((key: string) => key) as Parameters<
  typeof computeNavigationDestinations
>[3];

const config = {
  components: ["person", "tag", "scene", "script"],
} as unknown as HassConfig;

const panel = (
  url_path: string,
  component_name: string,
  extra: Partial<PanelInfo> = {}
): PanelInfo => ({
  url_path,
  component_name,
  title: url_path,
  icon: null,
  config: null,
  ...extra,
});

const adminPanels: Panels = {
  home: panel("home", "home"),
  "dashboard-garden": panel("dashboard-garden", "lovelace", {
    title: "Garden",
  }),
  energy: panel("energy", "energy"),
  map: panel("map", "map"),
  history: panel("history", "history"),
  hacs: panel("hacs", "custom"),
  config: panel("config", "config"),
  profile: panel("profile", "profile"),
  notfound: panel("notfound", "notfound"),
  hidden: panel("hidden", "lovelace", { show_in_sidebar: false }),
};

// The backend does not send panels that require admin to other users.
const { config: _config, ...userPanels } = adminPanels;

const destinations = (panels: Panels) =>
  computeNavigationDestinations(panels, "home", config, localize, locale);

describe("computeNavigationDestinations", () => {
  it("groups panels and Settings pages for admins", () => {
    const byId = Object.fromEntries(
      destinations(adminPanels).map((d) => [d.id, d.group])
    );
    expect(byId).toMatchObject({
      home: "dashboards",
      "dashboard-garden": "dashboards",
      energy: "dashboards",
      history: "records",
      hacs: "extend",
      devices: "home",
      automations: "automate",
      tools: "system",
      config: "system",
    });
  });

  it("leaves out profile, system panels and panels hidden from navigation", () => {
    const ids = destinations(adminPanels).map((d) => d.id);
    expect(ids).not.toContain("profile");
    expect(ids).not.toContain("notfound");
    expect(ids).not.toContain("hidden");
  });

  it("only offers Settings pages to people who can open Settings", () => {
    const ids = destinations(userPanels).map((d) => d.id);
    expect(ids).not.toContain("devices");
    expect(ids).not.toContain("tools");
    expect(ids).not.toContain("config");
  });

  it("puts the landing page first and Settings last in its group", () => {
    const list = destinations(adminPanels);
    expect(list[0].id).toBe("home");
    const system = list.filter((d) => d.group === "system").map((d) => d.id);
    expect(system[system.length - 1]).toBe("config");
  });
});

describe("computePinIds", () => {
  it("uses the default pins for someone who never arranged the sidebar", () => {
    expect(computePinIds(adminPanels, "home", undefined, locale)).toEqual(
      DEFAULT_PINS
    );
    expect(computePinIds(adminPanels, "home", {}, locale)).toEqual(
      DEFAULT_PINS
    );
  });

  it("keeps an arranged sidebar as pins, with Settings at the end", () => {
    expect(
      computePinIds(
        adminPanels,
        "home",
        { panelOrder: ["map", "energy"], hiddenPanels: ["history"] },
        locale
      )
    ).toEqual(["map", "energy", "dashboard-garden", "hacs", "config"]);
  });

  it("prefers stored pins over the old sidebar", () => {
    expect(
      computePinIds(
        adminPanels,
        "home",
        { panelOrder: ["map"], pins: ["energy"] },
        locale
      )
    ).toEqual(["energy"]);
  });
});

describe("resolvePins", () => {
  it("starts with the landing page and skips duplicates and unknown ids", () => {
    const pins = resolvePins(destinations(userPanels), "home", [
      "home",
      "energy",
      "devices",
      "gone",
      "energy",
    ]);
    expect(pins.map((p) => p.id)).toEqual(["home", "energy"]);
  });
});

describe("findActiveDestination", () => {
  const list = destinations(adminPanels);

  it("prefers a page over the panel it lives in", () => {
    expect(findActiveDestination(list, "/config/devices/device/abc")?.id).toBe(
      "devices"
    );
    expect(findActiveDestination(list, "/config/automation/edit/1")?.id).toBe(
      "automations"
    );
    expect(findActiveDestination(list, "/config/integrations")?.id).toBe(
      "config"
    );
  });

  it("matches whole path segments only", () => {
    expect(findActiveDestination(list, "/energy")?.id).toBe("energy");
    expect(findActiveDestination(list, "/energy-extra")).toBeUndefined();
  });
});
