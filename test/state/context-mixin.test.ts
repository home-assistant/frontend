import { ContextEvent } from "@lit/context";
import type {
  Connection,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { statesContext } from "../../src/data/context";
import { contextMixin } from "../../src/state/context-mixin";
import { HassBaseEl } from "../../src/state/hass-base-mixin";
import type { HomeAssistant } from "../../src/types";
import { createMockEntityStatesStore } from "./mock-entity-states-store";

const coll = vi.hoisted(() => ({
  state: undefined as HassEntityStates | undefined,
  listener: undefined as ((states: HassEntityStates) => void) | undefined,
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
}));

vi.mock("home-assistant-js-websocket", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  entityStatesColl: () => coll,
  getEntityStatesStore: () => createMockEntityStatesStore(),
}));

class ContextElement extends contextMixin(HassBaseEl) {
  public connect(hass: HomeAssistant) {
    this.hass = hass;
    this.hassConnected();
  }
}
customElements.define("test-context-element", ContextElement);

declare global {
  interface HTMLElementTagNameMap {
    "test-context-element": ContextElement;
  }
}

// Protects the lazy statesContext: no entity states subscription until a
// consumer needs one, and none left behind once all consumers are gone.
describe("context mixin states context", () => {
  let element: ContextElement;
  const loaded = { "light.kitchen": {} } as unknown as HassEntityStates;

  const requestStates = () => {
    const consumer = document.createElement("div");
    element.appendChild(consumer);
    const callback = vi.fn();
    consumer.dispatchEvent(
      new ContextEvent(statesContext, consumer, callback, true)
    );
    return callback;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    window.matchMedia = (() => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as any;
    coll.state = loaded;
    coll.subscribe.mockReset().mockImplementation((listener) => {
      coll.listener = listener;
      return coll.unsubscribe as UnsubscribeFunc;
    });
    coll.unsubscribe.mockReset();
    element = document.createElement("test-context-element");
    document.body.appendChild(element);
    element.connect({
      connection: {} as Connection,
    } as HomeAssistant);
  });

  afterEach(() => {
    element.remove();
    vi.useRealTimers();
  });

  it("does not subscribe before a consumer asks for the states", () => {
    expect(coll.subscribe).not.toHaveBeenCalled();
  });

  it("gives a consumer the loaded states and their updates", () => {
    const callback = requestStates();

    expect(coll.subscribe).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenLastCalledWith(loaded, expect.any(Function));

    const updated = { "light.hall": {} } as unknown as HassEntityStates;
    coll.listener!(updated);

    expect(callback).toHaveBeenLastCalledWith(updated, expect.any(Function));
  });

  it("unsubscribes after the last consumer has been gone for a while", () => {
    const callback = requestStates();
    const dispose = callback.mock.lastCall![1] as () => void;

    dispose();
    vi.advanceTimersByTime(4999);
    expect(coll.unsubscribe).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(coll.unsubscribe).toHaveBeenCalledTimes(1);
  });
});
