import { describe, expect, it, vi } from "vitest";
import type {
  EntityStatesChange,
  EntityStatesListener,
  EntityStatesStore,
  HassEntityState,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import {
  EntityStatesHub,
  subscribeLegacyEntityStates,
} from "../../src/state/entity-states-hub";

const makeEntity = (entityId: string, state: string): HassEntityState =>
  ({ entity_id: entityId, state, attributes: {} }) as HassEntityState;

const createMockStore = () => {
  const states = new Map<string, HassEntityState>();
  const listeners = new Set<EntityStatesListener>();
  const store = {
    states,
    ready: false,
    subscribe: (listener: EntityStatesListener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(change: EntityStatesChange) {
      listeners.forEach((l) => l(states, change));
    },
    replace(record: HassEntityStates) {
      states.clear();
      Object.values(record).forEach((s) => states.set(s.entity_id, s));
      store.ready = true;
      store.emit({ replace: true, changed: new Map() });
    },
    set(stateObj: HassEntityState) {
      const prev = states.get(stateObj.entity_id);
      states.set(stateObj.entity_id, stateObj);
      store.emit({
        replace: false,
        changed: new Map([[stateObj.entity_id, prev]]),
      });
    },
    remove(entityId: string) {
      const prev = states.get(entityId);
      states.delete(entityId);
      store.emit({ replace: false, changed: new Map([[entityId, prev]]) });
    },
    listenerCount: () => listeners.size,
  };
  return store satisfies EntityStatesStore;
};

describe("EntityStatesHub", () => {
  it("routes store changes only to listeners of the changed entities", () => {
    const store = createMockStore();
    const hub = new EntityStatesHub();
    hub.connect(store);
    store.replace({ "light.a": makeEntity("light.a", "on") });
    expect(hub.connected).toBe(true);
    expect(hub.ready).toBe(true);
    expect(hub.get("light.a")?.state).toBe("on");

    const a = vi.fn();
    const b = vi.fn();
    hub.subscribeEntity("light.a", a);
    hub.subscribeEntity("light.b", b);

    store.set(makeEntity("light.a", "off"));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();

    store.replace({});
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("calls a multi-entity listener once per batch", () => {
    const hub = new EntityStatesHub();
    hub.syncFromRecord({
      "light.a": makeEntity("light.a", "on"),
      "light.b": makeEntity("light.b", "on"),
    });
    const cb = vi.fn();
    const unsub = hub.subscribeEntities(["light.a", "light.b", "light.a"], cb);

    hub.syncFromRecord({
      "light.a": makeEntity("light.a", "off"),
      "light.b": makeEntity("light.b", "off"),
    });
    expect(cb).toHaveBeenCalledTimes(1);

    unsub();
    hub.syncFromRecord({});
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("skips listeners unsubscribed during dispatch", () => {
    const hub = new EntityStatesHub();
    hub.syncFromRecord({ "light.a": makeEntity("light.a", "on") });
    const second = vi.fn();
    const unsubs: UnsubscribeFunc[] = [];
    hub.subscribeEntity("light.a", () => unsubs.forEach((unsub) => unsub()));
    unsubs.push(hub.subscribeEntity("light.a", second));

    hub.syncFromRecord({ "light.a": makeEntity("light.a", "off") });
    expect(second).not.toHaveBeenCalled();
  });

  it("diffs records into additions, changes and removals", () => {
    const hub = new EntityStatesHub();
    const a = makeEntity("light.a", "on");
    const b = makeEntity("light.b", "on");
    const changes: EntityStatesChange[] = [];
    hub.subscribe((_states, change) => changes.push(change));

    hub.syncFromRecord({ "light.a": a, "light.b": b });
    expect(changes[0].replace).toBe(true);

    hub.syncFromRecord({ "light.a": a, "light.b": b });
    expect(changes).toHaveLength(1);

    const c = makeEntity("light.c", "on");
    hub.syncFromRecord({
      "light.b": makeEntity("light.b", "off"),
      "light.c": c,
    });
    expect(changes[1].replace).toBe(false);
    expect(new Map(changes[1].changed)).toEqual(
      new Map([
        ["light.b", b],
        ["light.c", undefined],
        ["light.a", a],
      ])
    );
    expect([...hub.states.keys()].sort()).toEqual(["light.b", "light.c"]);

    hub.syncFromRecord(undefined);
    expect(hub.ready).toBe(false);
    expect(hub.states.size).toBe(0);
    expect(changes[2].replace).toBe(true);
  });

  it("stops listening on disconnect and resumes on reconnect", () => {
    const store = createMockStore();
    const hub = new EntityStatesHub();
    const cb = vi.fn();
    hub.subscribeEntity("light.a", cb);
    hub.connect(store);
    store.replace({ "light.a": makeEntity("light.a", "on") });
    expect(cb).toHaveBeenCalledTimes(1);

    hub.disconnect();
    expect(hub.connected).toBe(false);
    expect(store.listenerCount()).toBe(0);
    store.set(makeEntity("light.a", "off"));
    expect(cb).toHaveBeenCalledTimes(1);

    hub.connect(store);
    store.set(makeEntity("light.a", "on"));
    expect(cb).toHaveBeenCalledTimes(2);
  });
});

describe("subscribeLegacyEntityStates", () => {
  it("keeps an immutable record in sync with the store", () => {
    const store = createMockStore();
    const records: HassEntityStates[] = [];
    subscribeLegacyEntityStates(store, (states) => records.push(states));

    const a = makeEntity("light.a", "on");
    store.replace({ "light.a": a });
    expect(records[0]).toEqual({ "light.a": a });

    const b = makeEntity("light.b", "on");
    store.set(b);
    const a2 = makeEntity("light.a", "off");
    store.set(a2);
    store.remove("light.b");

    expect(records[1]).toEqual({ "light.a": a, "light.b": b });
    expect(records[2]).toEqual({ "light.a": a2, "light.b": b });
    expect(records[3]).toEqual({ "light.a": a2 });
    expect(records[0]).toEqual({ "light.a": a });
    expect(new Set(records).size).toBe(4);
  });
});
