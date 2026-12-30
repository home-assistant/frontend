import type { HassEntityStates } from "home-assistant-js-websocket";
import { ReactiveElement } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { statesContext } from "../../src/data/context";
import {
  LegacyHassStatesController,
  withHassStates,
} from "../../src/state/legacy-hass-states";
import type { HomeAssistant } from "../../src/types";

class LegacyHost extends ReactiveElement {}
customElements.define("test-legacy-hass-states-host", LegacyHost);

declare global {
  interface HTMLElementTagNameMap {
    "test-legacy-hass-states-host": LegacyHost;
  }
}

const statesOf = (entityId: string) =>
  ({ [entityId]: { entity_id: entityId } }) as unknown as HassEntityStates;

// A `hass` whose `states` getter, like the app's, must not be read.
const lazyHass = (getter: () => HassEntityStates) => {
  const hass = { language: "en" } as unknown as HomeAssistant;
  Object.defineProperty(hass, "states", {
    get: getter,
    enumerable: true,
    configurable: true,
  });
  return hass;
};

describe("withHassStates", () => {
  it("sets states without reading the lazy getter", () => {
    const getter = vi.fn(() => statesOf("light.old"));
    const states = statesOf("light.new");

    const result = withHassStates(lazyHass(getter), states);

    expect(getter).not.toHaveBeenCalled();
    expect(result.states).toBe(states);
    expect(result.language).toBe("en");
  });
});

// Protects custom elements' live `hass.states`: they get a new `hass` with
// fixed states on each state change, and the subscription only exists
// while a host needs it.
describe("LegacyHassStatesController", () => {
  let parent: HTMLDivElement;
  let host: LegacyHost;
  let deliver: ((states: HassEntityStates) => void) | undefined;
  let unsubscribe: ReturnType<typeof vi.fn<() => void>>;
  let requests: number;
  let hass: HomeAssistant;
  let onHass: ReturnType<typeof vi.fn<(hass: HomeAssistant) => void>>;
  let controller: LegacyHassStatesController;

  beforeEach(() => {
    requests = 0;
    deliver = undefined;
    unsubscribe = vi.fn<() => void>();
    parent = document.createElement("div");
    parent.addEventListener("context-request", (ev: Event) => {
      const contextEv = ev as Event & {
        context: unknown;
        callback: (value: HassEntityStates, unsub?: () => void) => void;
      };
      if (contextEv.context !== statesContext) {
        return;
      }
      ev.stopPropagation();
      requests++;
      deliver = (states) => contextEv.callback(states, unsubscribe);
      deliver(statesOf("light.first"));
    });
    document.body.appendChild(parent);
    host = document.createElement("test-legacy-hass-states-host");
    parent.appendChild(host);
    hass = lazyHass(() => statesOf("light.live"));
    onHass = vi.fn<(hass: HomeAssistant) => void>();
    controller = new LegacyHassStatesController(host, {
      getHass: () => hass,
      onHass,
    });
  });

  afterEach(() => {
    parent.remove();
  });

  it("does not subscribe while inactive", () => {
    expect(requests).toBe(0);
    expect(controller.apply(hass)).toBe(hass);
  });

  it("hands over a new hass with fixed states on every change", () => {
    controller.setActive(true);
    const first = onHass.mock.lastCall![0] as HomeAssistant;
    expect(first.states).toEqual(statesOf("light.first"));

    const updated = statesOf("light.updated");
    deliver!(updated);
    const second = onHass.mock.lastCall![0] as HomeAssistant;

    expect(second).not.toBe(first);
    expect(second.states).toBe(updated);
    expect(first.states).not.toBe(second.states);
    expect(controller.apply(hass).states).toBe(updated);
  });

  it("unsubscribes when deactivated", () => {
    controller.setActive(true);
    controller.setActive(false);

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(controller.apply(hass)).toBe(hass);
  });

  it("unsubscribes when deactivated by the first delivery", () => {
    onHass.mockImplementation(() => controller.setActive(false));
    controller.setActive(true);

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(controller.apply(hass)).toBe(hass);
  });

  it("unsubscribes when the host is disconnected", () => {
    controller.setActive(true);
    host.remove();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
