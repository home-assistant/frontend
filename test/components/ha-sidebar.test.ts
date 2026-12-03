import type { HassEntities } from "home-assistant-js-websocket";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/components/ha-sidebar";
import { UpdateEntityFeature } from "../../src/data/update";
import type { HomeAssistant } from "../../src/types";
import { createMockEntityState, createMockHass } from "../fixtures/hass";

vi.mock("@lit-labs/observers/resize-controller", () => ({
  ResizeController: class {
    observe = vi.fn();

    unobserve = vi.fn();
  },
}));
vi.mock("../../src/components/animation/ha-fade-in", () => ({}));
vi.mock("../../src/components/ha-icon", () => ({}));
vi.mock("../../src/components/ha-icon-button", () => ({}));
vi.mock("../../src/components/item/ha-list-item-button", () => ({}));
vi.mock("../../src/data/frontend", () => ({
  subscribeFrontendUserData: vi.fn(() => vi.fn()),
}));
vi.mock("../../src/data/persistent_notification", () => ({
  subscribeNotifications: vi.fn(() => vi.fn()),
}));
vi.mock("../../src/data/repairs", () => ({
  subscribeRepairsIssueRegistry: vi.fn(() => vi.fn()),
}));

const upd = (id: string, state: "on" | "off") =>
  createMockEntityState(id, state, {
    supported_features: UpdateEntityFeature.INSTALL,
  });
const hidden = (entity_id: string) => ({ entity_id, hidden: true, labels: [] });

let el: HTMLElementTagNameMap["ha-sidebar"] | undefined;
const badge = () =>
  el!.shadowRoot!.querySelector(".configuration .badge")?.textContent?.trim();

const mount = async (states: HassEntities) => {
  el = document.createElement("ha-sidebar");
  el.hass = {
    ...createMockHass(states),
    panels: {},
    panelUrl: "home",
    user: { is_admin: true, name: "Admin" },
    auth: {},
    connected: true,
    connection: {},
  } as unknown as HomeAssistant;
  document.body.append(el);
  await el.updateComplete;
  return vi.spyOn(el as unknown as { render: () => unknown }, "render");
};

const setHass = async (patch: Partial<HomeAssistant>) => {
  el!.hass = { ...el!.hass, ...patch };
  await el!.updateComplete;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  el?.remove();
  el = undefined;
  vi.useRealTimers();
});

describe("ha-sidebar", () => {
  it("skips re-render on unrelated hass.states changes", async () => {
    const renderSpy = await mount({
      "sensor.a": createMockEntityState("sensor.a", "1"),
    });
    await setHass({
      states: { "sensor.a": createMockEntityState("sensor.a", "2") },
    });
    await vi.advanceTimersByTimeAsync(5000);
    await setHass({
      states: { "sensor.a": createMockEntityState("sensor.a", "3") },
    });
    expect(renderSpy).not.toHaveBeenCalled();
  });

  it("updates count via leading/trailing throttle and respects hidden entities", async () => {
    const renderSpy = await mount({ "update.a": upd("update.a", "off") });
    expect(badge()).toBeUndefined();

    await vi.advanceTimersByTimeAsync(5000);
    await setHass({ states: { "update.a": upd("update.a", "on") } });
    expect(badge()).toBe("1");
    expect(renderSpy).toHaveBeenCalledTimes(1);

    await setHass({
      states: {
        ...el!.hass.states,
        "update.b": upd("update.b", "on"),
        "update.h": upd("update.h", "on"),
      },
      entities: { "update.h": hidden("update.h") },
    });
    expect(badge()).toBe("1");

    await vi.advanceTimersByTimeAsync(5000);
    await el!.updateComplete;
    expect(badge()).toBe("2");
    expect(renderSpy).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(5000);
    await setHass({
      entities: { ...el!.hass.entities, "update.b": hidden("update.b") },
    });
    expect(badge()).toBe("1");
  });

  it("cancels pending recount on disconnect and recalculates on reconnect", async () => {
    const renderSpy = await mount({ "update.a": upd("update.a", "off") });
    await setHass({ states: { "update.a": upd("update.a", "on") } });
    el!.remove();
    await vi.advanceTimersByTimeAsync(5000);
    expect(renderSpy).not.toHaveBeenCalled();

    document.body.append(el!);
    await el!.updateComplete;
    expect(badge()).toBe("1");
  });
});
