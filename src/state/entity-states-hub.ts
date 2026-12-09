import type {
  EntityStatesChange,
  EntityStatesListener,
  EntityStatesStore,
  HassEntityState,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";

export const EMPTY_CHANGES: ReadonlyMap<string, HassEntityState | undefined> =
  new Map();

interface EntityListener {
  cb: () => void;
  active: boolean;
}

const addEntries = (
  entries: Set<EntityListener> | undefined,
  set: Set<EntityListener>
) => {
  const result = entries ?? new Set<EntityListener>();
  set.forEach((entry) => result.add(entry));
  return result;
};

const REPLACE_CHANGE: EntityStatesChange = {
  replace: true,
  changed: EMPTY_CHANGES,
};

/**
 * Entity state source shared through `entityStatesHubContext`. Backed by the
 * live websocket `EntityStatesStore`, or by plain `hass.states` records on
 * hosts without a connection (demo, gallery, tests).
 */
export class EntityStatesHub {
  private _store?: EntityStatesStore;

  private _unsubStore?: UnsubscribeFunc;

  private _localStates = new Map<string, HassEntityState>();

  private _localReady = false;

  private _entityListeners = new Map<string, Set<EntityListener>>();

  private _listeners = new Set<EntityStatesListener>();

  public get states(): ReadonlyMap<string, HassEntityState> {
    return this._store ? this._store.states : this._localStates;
  }

  public get ready(): boolean {
    return this._store ? this._store.ready : this._localReady;
  }

  public get connected(): boolean {
    return this._store !== undefined;
  }

  public get(entityId: string): HassEntityState | undefined {
    return this.states.get(entityId);
  }

  public connect(store: EntityStatesStore): void {
    if (this._store === store) {
      return;
    }
    this.disconnect();
    this._localStates.clear();
    this._localReady = false;
    this._store = store;
    this._unsubStore = store.subscribe((states, change) =>
      this._dispatch(states, change)
    );
  }

  public disconnect(): void {
    this._unsubStore?.();
    this._unsubStore = undefined;
    this._store = undefined;
  }

  public subscribeEntity(entityId: string, cb: () => void): UnsubscribeFunc {
    return this.subscribeEntities([entityId], cb);
  }

  public subscribeEntities(
    entityIds: Iterable<string>,
    cb: () => void
  ): UnsubscribeFunc {
    const ids = new Set(entityIds);
    const entry: EntityListener = { cb, active: true };
    for (const id of ids) {
      let set = this._entityListeners.get(id);
      if (!set) {
        set = new Set();
        this._entityListeners.set(id, set);
      }
      set.add(entry);
    }
    return () => {
      entry.active = false;
      for (const id of ids) {
        const set = this._entityListeners.get(id);
        if (set?.delete(entry) && set.size === 0) {
          this._entityListeners.delete(id);
        }
      }
    };
  }

  public subscribe(listener: EntityStatesListener): UnsubscribeFunc {
    // Wrap so the same function can be subscribed more than once.
    const entry: EntityStatesListener = (states, change) =>
      listener(states, change);
    this._listeners.add(entry);
    return () => {
      this._listeners.delete(entry);
    };
  }

  public syncFromRecord(record: HassEntityStates | null | undefined): void {
    if (!record) {
      if (this._localReady) {
        this._localStates.clear();
        this._localReady = false;
        this._dispatch(this._localStates, REPLACE_CHANGE);
      }
      return;
    }
    if (!this._localReady) {
      for (const [id, stateObj] of Object.entries(record)) {
        this._localStates.set(id, stateObj);
      }
      this._localReady = true;
      this._dispatch(this._localStates, REPLACE_CHANGE);
      return;
    }
    const changed = new Map<string, HassEntityState | undefined>();
    for (const [id, next] of Object.entries(record)) {
      const prev = this._localStates.get(id);
      if (prev !== next) {
        changed.set(id, prev);
        this._localStates.set(id, next);
      }
    }
    for (const [id, prev] of this._localStates) {
      if (!Object.prototype.hasOwnProperty.call(record, id)) {
        changed.set(id, prev);
        this._localStates.delete(id);
      }
    }
    if (changed.size > 0) {
      this._dispatch(this._localStates, { replace: false, changed });
    }
  }

  private _dispatch(
    states: ReadonlyMap<string, HassEntityState>,
    change: EntityStatesChange
  ): void {
    let entries: Set<EntityListener> | undefined;
    if (change.replace) {
      for (const set of this._entityListeners.values()) {
        entries = addEntries(entries, set);
      }
    } else {
      for (const id of change.changed.keys()) {
        const set = this._entityListeners.get(id);
        if (set) {
          entries = addEntries(entries, set);
        }
      }
    }
    if (entries) {
      for (const entry of entries) {
        if (entry.active) {
          entry.cb();
        }
      }
    }
    for (const listener of [...this._listeners]) {
      if (this._listeners.has(listener)) {
        listener(states, change);
      }
    }
  }
}

/**
 * Keeps a plain `HassEntityStates` record in sync with the store for the
 * legacy `hass.states` / `statesContext` path. Every change yields a new
 * record object.
 */
export const subscribeLegacyEntityStates = (
  store: EntityStatesStore,
  onChange: (states: HassEntityStates) => void
): UnsubscribeFunc => {
  let current: HassEntityStates | undefined;
  return store.subscribe((states, change) => {
    if (change.replace || !current) {
      current = Object.fromEntries(states);
    } else {
      const next = { ...current };
      for (const id of change.changed.keys()) {
        const stateObj = states.get(id);
        if (stateObj) {
          next[id] = stateObj;
        } else {
          delete next[id];
        }
      }
      current = next;
    }
    onChange(current);
  });
};
