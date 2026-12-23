import type {
  EntityStates,
  EntityStatesChange,
  HassEntityState,
  Unsubscribe,
} from "../../types";
import { subscribeAll, subscribeEntry } from "../collection/subscribe";
import { ENTITY_STATES } from "./hub";

/**
 * Subscribes to the state of an entity. `callback` runs right away and then
 * only when this entity changes. It gets `undefined` while the entity does
 * not exist, and `null` while Home Assistant has not loaded the states yet or
 * `host` is not inside Home Assistant.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 *
 * @example
 * const unsubscribe = subscribeEntityState(this, {
 *   entityId: "light.kitchen",
 *   callback: (stateObj) => this.#render(stateObj),
 * });
 */
export const subscribeEntityState = (
  host: Element,
  {
    entityId,
    callback,
  }: {
    entityId: string;
    callback: (state: HassEntityState | null | undefined) => void;
  }
): Unsubscribe => subscribeEntry(ENTITY_STATES, host, entityId, callback);

/**
 * Subscribes to all entity states. `callback` runs right away and then every
 * time any entity changes, with `null` while Home Assistant has not loaded
 * the states yet. `change` lists the entities that changed, mapped to their
 * previous state, or has `replace` set when all states are new. Prefer
 * {@link subscribeEntityState} when you only need a few entities: it runs far
 * less often.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 *
 * @example
 * const unsubscribe = subscribeAllEntityStates(this, {
 *   callback: (states, change) => {
 *     if (change.replace || change.changed.has("light.kitchen")) {
 *       this.#render(states);
 *     }
 *   },
 * });
 */
export const subscribeAllEntityStates = (
  host: Element,
  {
    callback,
  }: {
    callback: (states: EntityStates | null, change: EntityStatesChange) => void;
  }
): Unsubscribe => subscribeAll(ENTITY_STATES, host, callback);
