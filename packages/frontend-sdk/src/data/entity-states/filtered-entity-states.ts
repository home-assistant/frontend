import type { HassEntityState, Unsubscribe } from "../../types";
import { subscribeFiltered } from "../collection/subscribe";
import { ENTITY_STATES } from "./hub";

/** Whether an entity belongs in the filtered entity states. */
export type EntityStatesFilter = (
  entityId: string,
  stateObj: HassEntityState
) => boolean;

/**
 * Subscribes to the entities that `filter` matches. `callback` runs right
 * away with a record of them keyed by entity ID, or `null` while Home
 * Assistant has not loaded the states yet. After that it runs only when a
 * matching entity was added, removed or changed.
 *
 * `filter` runs for every entity when the states load, and after that only
 * for the entities that changed. To filter differently, subscribe again.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 *
 * @example
 * const unsubscribe = subscribeFilteredEntityStates(this, {
 *   filter: (entityId) => entityId.startsWith("light."),
 *   callback: (lights) => this.#render(lights),
 * });
 */
export const subscribeFilteredEntityStates = (
  host: Element,
  {
    filter,
    callback,
  }: {
    filter: EntityStatesFilter;
    callback: (states: Record<string, HassEntityState> | null) => void;
  }
): Unsubscribe => subscribeFiltered(ENTITY_STATES, host, filter, callback);
