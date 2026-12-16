import { describe, expect, it, vi } from "vitest";
import type {
  EntityStatesChange,
  EntityStatesListener,
  EntityStatesStore,
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import { EntityStatesHub } from "../../src/state/entity-states-hub";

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

  it("calls a multi-entity listener once per multi-entity batch and once on replace", () => {
    const store = createMockStore();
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
});
