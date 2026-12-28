import { describe, expect, it, vi } from "vitest";
import type { HassEntityState } from "home-assistant-js-websocket";
import { EntityStatesHub } from "../../src/state/entity-states-hub";
import { createMockEntityStatesStore } from "./mock-entity-states-store";

const nextTick = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve);
  });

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

  it("does not replay states to a listener that subscribes when ready", async () => {
    const store = createMockEntityStatesStore({
      "light.a": makeEntity("light.a", "on"),
    });
    // Like the real store, replay the states to new listeners on the next tick.
    const storeSubscribe = store.subscribe;
    store.subscribe = (listener) => {
      const unsub = storeSubscribe(listener);
      setTimeout(() =>
        listener(store.states, { replace: true, changed: new Map() })
      );
      return unsub;
    };
    const hub = new EntityStatesHub(store);
    await nextTick();

    const listener = vi.fn();
    hub.subscribe(listener);
    await nextTick();
    expect(listener).not.toHaveBeenCalled();

    store.set(makeEntity("light.a", "off"));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("skips listeners removed during a dispatch", () => {
    const store = createMockEntityStatesStore();
    const hub = new EntityStatesHub(store);
    let unsubSecond: () => void = () => undefined;
    const first = vi.fn(() => {
      unsubSecond();
    });
    const second = vi.fn();
    hub.subscribe(first);
    unsubSecond = hub.subscribe(second);

    store.set(makeEntity("light.a", "on"));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it("does not call a listener added by an entity callback for the same change", () => {
    const store = createMockEntityStatesStore();
    const hub = new EntityStatesHub(store);
    const listener = vi.fn();
    hub.subscribeEntities(["light.a"], () => {
      hub.subscribe(listener);
    });

    store.set(makeEntity("light.a", "on"));
    expect(listener).not.toHaveBeenCalled();

    store.set(makeEntity("light.b", "on"));
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it("keeps calling listeners after one throws and reports the error", () => {
    const store = createMockEntityStatesStore();
    const hub = new EntityStatesHub(store);
    const error = new Error("listener failed");
    const fail = () => {
      throw error;
    };
    const entityCb = vi.fn();
    const listener = vi.fn();
    hub.subscribeEntities(["light.a"], fail);
    hub.subscribeEntities(["light.a"], entityCb);
    hub.subscribe(fail);
    hub.subscribe(listener);
    const reported: unknown[] = [];
    const reject = vi.spyOn(Promise, "reject").mockImplementation((reason) => {
      reported.push(reason);
      return Promise.resolve() as never;
    });

    try {
      store.set(makeEntity("light.a", "on"));
    } finally {
      reject.mockRestore();
    }
    expect(entityCb).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(reported).toEqual([error, error]);
  });
});
