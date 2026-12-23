import { updateFilteredRecord } from "../../common/filtered-record";
import { isolateCallback } from "../../common/isolate-callback";
import type {
  EntityStates,
  EntityStatesChange,
  HassEntityState,
  Unsubscribe,
} from "../../types";
import { subscribeAllEntityStates } from "./index";

type EntityStatesRecord = Record<string, HassEntityState>;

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
    callback: (states: EntityStatesRecord | null) => void;
  }
): Unsubscribe => {
  const onStates = isolateCallback(callback);
  let initialized = false;
  let filtered = false;
  let last: EntityStatesRecord | null = null;
  const onChange = (
    states: EntityStates | null,
    change: EntityStatesChange
  ): void => {
    let next: EntityStatesRecord | null = null;
    if (states) {
      // After `filter` threw, the record can miss a change, so filter all
      // entities again
      const wasFiltered = filtered;
      filtered = false;
      next = updateFilteredRecord(
        last,
        states,
        change.replace || !wasFiltered ? undefined : change.changed.keys(),
        filter
      );
      filtered = true;
    }
    if (initialized && next === last) {
      return;
    }
    initialized = true;
    // A copy, so a card that changes its record does not change what the
    // next update starts from
    last = next && { ...next };
    onStates(next);
  };
  return subscribeAllEntityStates(host, { callback: onChange });
};
