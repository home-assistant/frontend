import { describe, expect, it, vi } from "vitest";
import type {
  EntityStatesChange,
  EntityStatesListener,
  EntityStatesStore,
  HassEntityState,
  HassEntityStates,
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
  };
  return store satisfies EntityStatesStore;
};

describe("EntityStatesHub", () => {
  it("routes store changes only to listeners of the changed entities", () => {
    const store = createMockStore();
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
