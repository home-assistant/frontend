import type { EntityStatesHub as EntityStatesHubContract } from "@home-assistant/frontend-sdk";
import type {
  EntityStatesChange,
  EntityStatesListener,
  EntityStatesStore,
  HassEntityState,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";

/**
 * Read-only per-entity state index shared through `entityStatesHubContext`,
 * backed by `EntityStatesStore` from `home-assistant-js-websocket`. Custom
 * elements read it through `@home-assistant/frontend-sdk`, so it implements
 * the SDK's contract.
 */
export class EntityStatesHub implements EntityStatesHubContract {
  private readonly _store: EntityStatesStore;

  private _entityListeners = new Map<string, Set<() => void>>();

  constructor(store: EntityStatesStore) {
    this._store = store;
    store.subscribe((_states, change) => this._dispatch(change));
  }

  public get ready(): boolean {
    return this._store.ready;
  }

  public get states(): ReadonlyMap<string, HassEntityState> {
    return this._store.states;
  }

  public subscribe(listener: EntityStatesListener): UnsubscribeFunc {
    return this._store.subscribe(listener);
  }

  public get(entityId: string): HassEntityState | undefined {
    return this._store.states.get(entityId);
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
      const callbacks = new Set<() => void>();
      for (const listeners of this._entityListeners.values()) {
        for (const cb of listeners) {
          callbacks.add(cb);
        }
      }
      for (const cb of callbacks) {
        cb();
      }
      return;
    }
    if (change.changed.size === 1) {
      for (const id of change.changed.keys()) {
        const listeners = this._entityListeners.get(id);
        if (listeners) {
          for (const cb of listeners) {
            cb();
          }
        }
      }
      return;
    }
    let callbacks: Set<() => void> | undefined;
    for (const id of change.changed.keys()) {
      const listeners = this._entityListeners.get(id);
      if (listeners) {
        callbacks ??= new Set();
        for (const cb of listeners) {
          callbacks.add(cb);
        }
      }
    }
    if (callbacks) {
      for (const cb of callbacks) {
        cb();
      }
    }
  }
}
