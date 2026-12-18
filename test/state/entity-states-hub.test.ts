import { describe, expect, it, vi } from "vitest";
import type { HassEntityState } from "home-assistant-js-websocket";
import { EntityStatesHub } from "../../src/state/entity-states-hub";
import { createMockEntityStatesStore } from "./mock-entity-states-store";

const makeEntity = (entityId: string, state: string): HassEntityState =>
  ({ entity_id: entityId, state, attributes: {} }) as HassEntityState;

describe("EntityStatesHub", () => {
  it("routes store changes only to listeners of the changed entities", () => {
    const store = createMockEntityStatesStore();
    const hub = new EntityStatesHub(store);
    store.replace({ "light.a": makeEntity("light.a", "on") });
    expect(hub.ready).toBe(true);
    expect(hub.get("light.a")?.state).toBe("on");

    const a = vi.fn();
    const b = vi.fn();
    const unsubA = hub.subscribeEntities(["light.a"], a);
    hub.subscribeEntities(["light.b"], b);

    store.set(makeEntity("light.a", "off"));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();

    store.replace({});
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(1);

    unsubA();
    store.set(makeEntity("light.a", "on"));
    expect(a).toHaveBeenCalledTimes(2);
  });

  it("calls a multi-entity listener once per multi-entity batch and once on replace", () => {
    const store = createMockEntityStatesStore();
    const hub = new EntityStatesHub(store);
    const cb = vi.fn();
    hub.subscribeEntities(["light.a", "light.b", "light.c"], cb);

    const a1 = makeEntity("light.a", "on");
    const b1 = makeEntity("light.b", "on");
    const c1 = makeEntity("light.c", "on");
    store.replace({ "light.a": a1, "light.b": b1, "light.c": c1 });
    expect(cb).toHaveBeenCalledTimes(1);

    store.states.set("light.a", makeEntity("light.a", "off"));
    store.states.set("light.b", makeEntity("light.b", "off"));
    store.emit({
      replace: false,
      changed: new Map([
        ["light.a", a1],
        ["light.b", b1],
      ]),
    });
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("exposes the store's states map and listeners", () => {
    const store = createMockEntityStatesStore();
    const hub = new EntityStatesHub(store);
    const listener = vi.fn();
    const unsub = hub.subscribe(listener);
    expect(hub.states).toBe(store.states);

    const light = makeEntity("light.a", "on");
    store.set(light);
    expect(listener).toHaveBeenCalledWith(store.states, {
      replace: false,
      changed: new Map([["light.a", undefined]]),
    });
    expect(hub.states.get("light.a")).toBe(light);

    unsub();
    store.set(makeEntity("light.a", "off"));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
