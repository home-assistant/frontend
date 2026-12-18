import type { HassEntityStates } from "home-assistant-js-websocket";
import { getOwn } from "../../common/get-own";
import type { EntityStates, HassEntityState, Unsubscribe } from "../../types";
import { CONTEXT_KEYS } from "../context/keys";
import { subscribeContext } from "../context/request";

/**
 * `callback` gets `undefined` while the states have not loaded, or when no
 * provider answers, because `host` is not inside Home Assistant's element
 * tree.
 */
export const subscribeStatesContext = (
  host: Element,
  callback: (states: HassEntityStates | undefined) => void
): Unsubscribe => {
  let answered = false;
  const unsubscribe = subscribeContext<HassEntityStates | null | undefined>(
    host,
    CONTEXT_KEYS.states,
    (states) => {
      answered = true;
      // Home Assistant provides `null` until the states have loaded
      callback(states ?? undefined);
    }
  );
  if (!answered) {
    callback(undefined);
  }
  return unsubscribe;
};

// Reads the record of the `states` context as `EntityStates` without copying
// it, because the record is replaced on every change
class RecordEntityStates implements EntityStates {
  private _size?: number;

  public constructor(private readonly _states: HassEntityStates) {}

  public get size(): number {
    this._size ??= Object.keys(this._states).length;
    return this._size;
  }

  public get(entityId: string): HassEntityState | undefined {
    return getOwn(this._states, entityId);
  }

  public has(entityId: string): boolean {
    return Object.prototype.hasOwnProperty.call(this._states, entityId);
  }

  public keys(): MapIterator<string> {
    return Object.keys(this._states).values();
  }

  public values(): MapIterator<HassEntityState> {
    return Object.values(this._states).values();
  }

  public entries(): MapIterator<[string, HassEntityState]> {
    return Object.entries(this._states).values();
  }

  public forEach(
    callback: (
      state: HassEntityState,
      entityId: string,
      map: EntityStates
    ) => void,
    thisArg?: unknown
  ): void {
    for (const [entityId, state] of Object.entries(this._states)) {
      callback.call(thisArg, state, entityId, this);
    }
  }

  public [Symbol.iterator](): MapIterator<[string, HassEntityState]> {
    return this.entries();
  }
}

export const toEntityStates = (
  states: HassEntityStates | undefined
): EntityStates | undefined =>
  states ? new RecordEntityStates(states) : undefined;
