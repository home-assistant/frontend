import type {
  EntityStatesChange,
  EntityStatesListener,
  EntityStatesStore,
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";

export const createMockEntityStatesStore = (initial?: HassEntityStates) => {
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
    sync(record: HassEntityStates) {
      if (!store.ready) {
        store.replace(record);
        return;
      }
      const changed = new Map<string, HassEntityState | undefined>();
      for (const [id, next] of Object.entries(record)) {
        const prev = states.get(id);
        if (prev !== next) {
          changed.set(id, prev);
          states.set(id, next);
        }
      }
      for (const [id, prev] of states) {
        if (!Object.prototype.hasOwnProperty.call(record, id)) {
          changed.set(id, prev);
          states.delete(id);
        }
      }
      if (changed.size > 0) {
        store.emit({ replace: false, changed });
      }
    },
  };
  if (initial) {
    store.sync(initial);
  }
  return store satisfies EntityStatesStore;
};
