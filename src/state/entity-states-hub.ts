import type {
  EntityStatesChange,
  EntityStatesStore,
  HassEntityState,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";

/**
 * Per-entity state index shared through `entityStatesHubContext`, backed by
 * `EntityStatesStore` from `home-assistant-js-websocket`.
 */
export class EntityStatesHub {
  private _store?: EntityStatesStore;

  private _unsubStore?: UnsubscribeFunc;

  private _entityListeners = new Map<string, Set<() => void>>();

  constructor(store?: EntityStatesStore) {
    if (store) {
      this.connect(store);
    }
  }

  public get ready(): boolean {
    return this._store?.ready ?? false;
  }

  public get(entityId: string): HassEntityState | undefined {
    return this._store?.states.get(entityId);
  }

  public connect(store: EntityStatesStore): void {
    if (this._store === store) {
      return;
    }
    this._unsubStore?.();
    this._store = store;
    this._unsubStore = store.subscribe((_states, change) =>
      this._dispatch(change)
    );
  }

  public subscribeEntities(
    entityIds: Iterable<string>,
    cb: () => void
  ): UnsubscribeFunc {
    const ids = new Set(entityIds);
    for (const id of ids) {
      let set = this._entityListeners.get(id);
      if (!set) {
        set = new Set();
        this._entityListeners.set(id, set);
      }
      set.add(cb);
    }
    return () => {
      for (const id of ids) {
        const set = this._entityListeners.get(id);
        if (set?.delete(cb) && set.size === 0) {
          this._entityListeners.delete(id);
        }
      }
    };
  }

  private _dispatch(change: EntityStatesChange): void {
    if (change.replace) {
      for (const listeners of this._entityListeners.values()) {
        for (const cb of listeners) {
          cb();
        }
      }
      return;
    }
    for (const id of change.changed.keys()) {
      const listeners = this._entityListeners.get(id);
      if (listeners) {
        for (const cb of listeners) {
          cb();
        }
      }
    }
  }
}

export const subscribeLegacyEntityStates = (
  store: EntityStatesStore,
  onChange: (states: HassEntityStates) => void
): UnsubscribeFunc =>
  store.subscribe((states) => onChange(Object.fromEntries(states)));
