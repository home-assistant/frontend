import type { HassEntityStates } from "home-assistant-js-websocket";
import { ReactiveElement } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configContext, statesContext } from "../../../../src/data/context";
import { StrategyDependenciesController } from "../../../../src/panels/lovelace/strategies/strategy-dependencies-controller";
import type { HomeAssistant } from "../../../../src/types";

const strategy = vi.hoisted(() => ({ shouldRegenerate: vi.fn() }));

vi.mock(
  "../../../../src/panels/lovelace/strategies/get-strategy",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getLoadedLovelaceStrategy: () => strategy,
  })
);

class StrategyHost extends ReactiveElement {}
customElements.define("test-strategy-dependencies-host", StrategyHost);

declare global {
  interface HTMLElementTagNameMap {
    "test-strategy-dependencies-host": StrategyHost;
  }
}

const statesOf = (entityId: string) =>
  ({ [entityId]: { entity_id: entityId } }) as unknown as HassEntityStates;

// Protects legacy custom strategies: `hass` no longer changes with the
// states, so `shouldRegenerate` must still see each state change.
describe("StrategyDependenciesController legacy strategies", () => {
  let parent: HTMLDivElement;
  let deliverStates: ((states: HassEntityStates) => void) | undefined;
  let currentStates: HassEntityStates;

  beforeEach(() => {
    strategy.shouldRegenerate.mockReset().mockReturnValue(true);
    currentStates = statesOf("light.first");
    parent = document.createElement("div");
    parent.addEventListener("context-request", (ev: Event) => {
      const contextEv = ev as Event & {
        context: unknown;
        callback: (value: unknown, unsub?: () => void) => void;
      };
      if (contextEv.context === configContext) {
        ev.stopPropagation();
        contextEv.callback({ config: { state: "RUNNING" } }, () => undefined);
      } else if (contextEv.context === statesContext) {
        ev.stopPropagation();
        deliverStates = (states) => contextEv.callback(states, () => undefined);
        deliverStates(currentStates);
      }
    });
    document.body.appendChild(parent);
  });

  afterEach(() => {
    parent.remove();
  });

  it("calls shouldRegenerate with old and new states on a state change", () => {
    const host = document.createElement("test-strategy-dependencies-host");
    parent.appendChild(host);
    const onRegenerate = vi.fn();
    const hass = { language: "en" } as unknown as HomeAssistant;
    const controller = new StrategyDependenciesController(host, {
      getHass: () => hass,
      onRegenerate,
    });

    controller.setStrategy("dashboard", { type: "custom:legacy" });
    const updated = statesOf("light.updated");
    deliverStates!(updated);

    expect(strategy.shouldRegenerate).toHaveBeenCalledTimes(1);
    const [, oldHass, newHass] = strategy.shouldRegenerate.mock.lastCall!;
    expect(oldHass.states).toEqual(statesOf("light.first"));
    expect(newHass.states).toBe(updated);
    expect(oldHass.states).not.toBe(newHass.states);
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it("compares with the states from before a disconnect", () => {
    const host = document.createElement("test-strategy-dependencies-host");
    parent.appendChild(host);
    let hass = { language: "en" } as unknown as HomeAssistant;
    const controller = new StrategyDependenciesController(host, {
      getHass: () => hass,
      onRegenerate: vi.fn(),
    });
    controller.setStrategy("dashboard", { type: "custom:legacy" });

    host.remove();
    currentStates = statesOf("light.missed");
    const oldHass = hass;
    hass = { ...hass, language: "de" } as HomeAssistant;
    Object.defineProperty(hass, "states", { get: () => currentStates });
    controller.hassUpdated(oldHass, hass);
    parent.appendChild(host);

    const [, lastOld, lastNew] = strategy.shouldRegenerate.mock.lastCall!;
    expect(lastOld.states).toEqual(statesOf("light.first"));
    expect(lastNew.states).toBe(currentStates);
  });
});
