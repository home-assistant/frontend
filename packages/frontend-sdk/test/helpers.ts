import type {
  EntityStatesChange,
  HassEntityState,
} from "home-assistant-js-websocket";

type Listener = (
  states: ReadonlyMap<string, HassEntityState>,
  change: EntityStatesChange
) => void;

export const entity = (entityId: string, state: string): HassEntityState => ({
  entity_id: entityId,
  state,
  attributes: {},
  context: { id: "", user_id: null, parent_id: null },
  last_changed: "",
  last_updated: "",
});

/**
 * Stand-in for the frontend's `EntityStatesHub`: one persistent `Map`, with
 * listeners per entity and for any change.
 */
export class FakeHub {
  public ready = true;

  public readonly states = new Map<string, HassEntityState>();

  private _entityListeners = new Map<string, Set<() => void>>();

  private _listeners = new Set<Listener>();

  public get(entityId: string): HassEntityState | undefined {
    return this.states.get(entityId);
  }

  public subscribeEntities(entityIds: Iterable<string>, callback: () => void) {
    const ids = [...entityIds];
    for (const id of ids) {
      if (!this._entityListeners.has(id)) {
        this._entityListeners.set(id, new Set());
      }
      this._entityListeners.get(id)!.add(callback);
    }
    return () => {
      for (const id of ids) {
        this._entityListeners.get(id)?.delete(callback);
      }
    };
  }

  public subscribe(callback: Listener) {
    this._listeners.add(callback);
    return () => {
      this._listeners.delete(callback);
    };
  }

  /** Loads the states, which calls every subscriber, like the frontend's hub. */
  public load(states: HassEntityState[]) {
    for (const state of states) {
      this.states.set(state.entity_id, state);
    }
    this.ready = true;
    const entityCallbacks = new Set(
      [...this._entityListeners.values()].flatMap((set) => [...set])
    );
    for (const callback of entityCallbacks) {
      callback();
    }
    for (const listener of this._listeners) {
      listener(this.states, { replace: true, changed: new Map() });
    }
  }

  public set(state: HassEntityState) {
    const previous = this.states.get(state.entity_id);
    this.states.set(state.entity_id, state);
    for (const callback of this._entityListeners.get(state.entity_id) ?? []) {
      callback();
    }
    const change = {
      replace: false,
      changed: new Map([[state.entity_id, previous]]),
    };
    for (const listener of this._listeners) {
      listener(this.states, change);
    }
  }
}
