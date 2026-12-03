import type { HassEntities, HassEntity } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UpdateEntityFeature } from "../../src/data/update";
import type { HomeAssistant } from "../../src/types";

import "../../src/components/ha-sidebar";

// Bundler-defined globals the sidebar's import graph reads at eval time.
vi.hoisted(() => {
  Object.assign(globalThis, {
    __STATIC_PATH__: "/",
    __HASS_URL__: "",
    __BUILD__: "modern",
    __VERSION__: "test",
    __BACKWARDS_COMPAT__: false,
    __SUPERVISOR__: false,
    __NAMESPACE__: "frontend",
  });
});

vi.mock("@lit-labs/observers/resize-controller", () => ({
  ResizeController: class {
    observe = vi.fn();

    unobserve = vi.fn();
  },
}));

vi.mock("../../src/components/animation/ha-fade-in", () => ({}));
vi.mock("../../src/components/ha-icon-button", () => ({}));
vi.mock("../../src/components/item/ha-list-item-button", () => ({}));
vi.mock("../../src/components/ha-tooltip", () => ({}));

vi.mock("../../src/data/frontend", () => ({
  subscribeFrontendUserData: vi.fn(() => () => undefined),
}));

vi.mock("../../src/data/persistent_notification", () => ({
  subscribeNotifications: vi.fn(() => () => undefined),
}));

vi.mock("../../src/data/repairs", () => ({
  subscribeRepairsIssueRegistry: vi.fn(() => () => undefined),
}));

type SidebarElement = HTMLElementTagNameMap["ha-sidebar"];

const updatesCount = (sidebar: SidebarElement): number =>
  (sidebar as unknown as { _updatesCount: number })._updatesCount;

const makeEntity = (
  entityId: string,
  state: string,
  attributes: Record<string, unknown> = {}
): HassEntity =>
  ({
    entity_id: entityId,
    state,
    attributes,
    last_changed: "",
    last_updated: "",
    context: { id: "", parent_id: null, user_id: null },
  }) as HassEntity;

const makeHass = (overrides: Partial<HomeAssistant> = {}): HomeAssistant =>
  ({
    connection: {} as HomeAssistant["connection"],
    connected: true,
    panels: {},
    panelUrl: "home",
    user: { id: "user-1", name: "Test", is_admin: true, is_owner: true },
    localize: (key: string) => key,
    locale: { language: "en" },
    language: "en",
    translationMetadata: { translations: {} },
    dockedSidebar: "docked",
    auth: {},
    userData: {},
    systemData: {},
    states: {} as HassEntities,
    entities: {},
    ...overrides,
  }) as unknown as HomeAssistant;

const elements: SidebarElement[] = [];

const mountSidebar = async (hass: HomeAssistant): Promise<SidebarElement> => {
  const sidebar = document.createElement("ha-sidebar") as SidebarElement;
  sidebar.hass = hass;
  sidebar.route = { prefix: "", path: "/home" };
  document.body.appendChild(sidebar);
  elements.push(sidebar);
  await sidebar.updateComplete;
  return sidebar;
};

afterEach(() => {
  elements.forEach((el) => el.remove());
  elements.length = 0;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ha-sidebar skips DOM re-renders on hass.states updates while still refreshing
// its throttled update badge count from states and entity visibility.
describe("ha-sidebar update gating", () => {
  it("skips re-rendering when unrelated entity states change", async () => {
    vi.useFakeTimers();
    const initialHass = makeHass({
      states: { "sensor.temp": makeEntity("sensor.temp", "20") },
    });
    const sidebar = await mountSidebar(initialHass);
    const renderSpy = vi.spyOn(
      sidebar as unknown as { render: () => unknown },
      "render"
    );

    sidebar.hass = {
      ...initialHass,
      states: { "sensor.temp": makeEntity("sensor.temp", "21") },
    };
    await sidebar.updateComplete;

    expect(renderSpy).not.toHaveBeenCalled();
  });

  it("updates the badge count on installable update changes across the throttle window", async () => {
    vi.useFakeTimers();
    const initialHass = makeHass({
      states: {
        "update.core": makeEntity("update.core", "off", {
          supported_features: UpdateEntityFeature.INSTALL,
        }),
      },
    });
    const sidebar = await mountSidebar(initialHass);
    expect(updatesCount(sidebar)).toBe(0);

    const renderSpy = vi.spyOn(
      sidebar as unknown as { render: () => unknown },
      "render"
    );

    // Within the 5s throttle window: defers recalculation without rendering.
    sidebar.hass = {
      ...initialHass,
      states: {
        "update.core": makeEntity("update.core", "on", {
          supported_features: UpdateEntityFeature.INSTALL,
        }),
      },
    };
    await sidebar.updateComplete;
    expect(renderSpy).not.toHaveBeenCalled();

    // Trailing throttle tick picks up the installable update and re-renders.
    vi.advanceTimersByTime(5000);
    await sidebar.updateComplete;
    expect(updatesCount(sidebar)).toBe(1);
    expect(renderSpy).toHaveBeenCalledTimes(1);

    // Leading edge after the window elapses applies synchronously in the same cycle.
    vi.advanceTimersByTime(5000);
    renderSpy.mockClear();
    sidebar.hass = {
      ...sidebar.hass,
      states: {
        "update.core": makeEntity("update.core", "off", {
          supported_features: UpdateEntityFeature.INSTALL,
        }),
      },
    };
    await sidebar.updateComplete;
    expect(updatesCount(sidebar)).toBe(0);
    expect(renderSpy).toHaveBeenCalledTimes(1);
  });

  it("ignores hidden update entities and recounts when visibility changes", async () => {
    vi.useFakeTimers();
    const states: HassEntities = {
      "update.core": makeEntity("update.core", "on", {
        supported_features: UpdateEntityFeature.INSTALL,
      }),
    };
    const initialHass = makeHass({
      states,
      entities: {
        "update.core": {
          entity_id: "update.core",
          hidden: true,
        } as HomeAssistant["entities"][string],
      },
    });
    const sidebar = await mountSidebar(initialHass);
    expect(updatesCount(sidebar)).toBe(0);

    vi.advanceTimersByTime(5000);
    const renderSpy = vi.spyOn(
      sidebar as unknown as { render: () => unknown },
      "render"
    );

    sidebar.hass = {
      ...initialHass,
      entities: {
        "update.core": {
          entity_id: "update.core",
          hidden: false,
        } as HomeAssistant["entities"][string],
      },
    };
    await sidebar.updateComplete;

    expect(updatesCount(sidebar)).toBe(1);
    expect(renderSpy).toHaveBeenCalledTimes(1);
  });

  it("recalculates the update count on reconnect after canceling a pending throttle", async () => {
    vi.useFakeTimers();
    const initialHass = makeHass({
      states: {
        "update.core": makeEntity("update.core", "off", {
          supported_features: UpdateEntityFeature.INSTALL,
        }),
      },
    });
    const sidebar = await mountSidebar(initialHass);
    expect(updatesCount(sidebar)).toBe(0);

    sidebar.hass = {
      ...initialHass,
      states: {
        "update.core": makeEntity("update.core", "on", {
          supported_features: UpdateEntityFeature.INSTALL,
        }),
      },
    };
    await sidebar.updateComplete;
    expect(updatesCount(sidebar)).toBe(0);

    // Detach before the trailing timer fires, then reattach with no new hass.
    sidebar.remove();
    document.body.appendChild(sidebar);
    await sidebar.updateComplete;

    expect(updatesCount(sidebar)).toBe(1);
  });
});
