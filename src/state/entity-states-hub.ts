import type { EntityStatesHub as EntityStatesHubContract } from "@home-assistant/frontend-sdk";
import type {
  EntityStatesChange,
  EntityStatesListener,
  EntityStatesStore,
  HassEntityState,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import { callSafely } from "../common/util/call-safely";
import { shallowEqual } from "../common/util/shallow-equal";

/**
 * Read-only per-entity state index shared through `entityStatesHubContext`,
 * backed by `EntityStatesStore` from `home-assistant-js-websocket`. Custom
 * elements read it through `@home-assistant/frontend-sdk`, so it implements
 * the SDK's contract.
 */
export class EntityStatesHub implements EntityStatesHubContract {
  private readonly _store: EntityStatesStore;

  private _entityListeners = new Map<string, Set<() => void>>();

  private _listeners = new Set<EntityStatesListener>();

  private _statesAtSubscribe?: Map<string, HassEntityState>;

  constructor(store: EntityStatesStore) {
    this._store = store;
    // A ready store first sends all states again as a replace. Skip it when
    // nothing changed since then, listeners already read these states.
    if (store.ready) {
      this._statesAtSubscribe = new Map(store.states);
    }
    store.subscribe((_states, change) => this._onStoreChange(change));
  }

  public get ready(): boolean {
    return this._store.ready;
  }

  public get states(): ReadonlyMap<string, HassEntityState> {
    return this._store.states;
  }

  /**
   * Calls `listener` on each state change after subscribing, not with the
   * current states. Read `states` for those.
   */
  public subscribe(listener: EntityStatesListener): UnsubscribeFunc {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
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

  private _onStoreChange(change: EntityStatesChange): void {
    const initial = this._statesAtSubscribe;
    this._statesAtSubscribe = undefined;
    if (initial && shallowEqual(initial, this._store.states)) {
      return;
    }
    this._dispatch(change);
  }

  private _dispatch(change: EntityStatesChange): void {
    const listeners = [...this._listeners];
    this._notifyEntityListeners(change);
    const states = this._store.states;
    for (const listener of listeners) {
      if (this._listeners.has(listener)) {
        callSafely(() => listener(states, change));
      }
    }
  }

  private _notifyEntityListeners(change: EntityStatesChange): void {
    if (change.replace) {
      const callbacks = new Set<() => void>();
      for (const listeners of this._entityListeners.values()) {
        for (const cb of listeners) {
          callbacks.add(cb);
        }
      }
      for (const cb of callbacks) {
        callSafely(cb);
      }
      return;
    }
    if (change.changed.size === 1) {
      for (const id of change.changed.keys()) {
        const listeners = this._entityListeners.get(id);
        if (listeners) {
          for (const cb of listeners) {
            callSafely(cb);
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
        callSafely(cb);
      }
    }
  }
}
