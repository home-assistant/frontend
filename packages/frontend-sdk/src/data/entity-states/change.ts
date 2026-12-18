import type { HassEntityStates } from "home-assistant-js-websocket";
import type { EntityStatesChange, HassEntityState } from "../../types";

/** All states are new, or there are none: on the first call and on (re)load. */
export const REPLACED: EntityStatesChange = Object.freeze({
  replace: true,
  changed: new Map(),
});

const hasOwn = (record: object, key: string) =>
  Object.prototype.hasOwnProperty.call(record, key);

type Changed = EntityStatesChange["changed"];

const findChanged = (
  previous: HassEntityStates,
  next: HassEntityStates
): Changed => {
  const changed = new Map<string, HassEntityState | undefined>();
  for (const entityId of Object.keys(next)) {
    const before = hasOwn(previous, entityId) ? previous[entityId] : undefined;
    if (before !== next[entityId]) {
      changed.set(entityId, before);
    }
  }
  for (const entityId of Object.keys(previous)) {
    if (!hasOwn(next, entityId)) {
      changed.set(entityId, previous[entityId]);
    }
  }
  return changed;
};

// Every subscriber gets the same pair of records for an update, so they share
// one comparison. Both records are weak keys, so old records can go away.
const sharedChanges = new WeakMap<
  HassEntityStates,
  WeakMap<HassEntityStates, Changed>
>();

const sharedChanged = (
  previous: HassEntityStates,
  next: HassEntityStates
): Changed => {
  let fromPrevious = sharedChanges.get(previous);
  if (!fromPrevious) {
    fromPrevious = new WeakMap();
    sharedChanges.set(previous, fromPrevious);
  }
  let changed = fromPrevious.get(next);
  if (!changed) {
    changed = findChanged(previous, next);
    fromPrevious.set(next, changed);
  }
  return changed;
};

/**
 * The change between two records of the `states` context, in the form the
 * entity states hub reports it: changed entities mapped to their previous
 * state. Comparing goes over all entities, so it only happens when `changed`
 * is read.
 */
export const diffEntityStates = (
  previous: HassEntityStates,
  next: HassEntityStates
): EntityStatesChange => {
  let changed: Changed | undefined;
  return {
    replace: false,
    get changed() {
      changed ??= sharedChanged(previous, next);
      return changed;
    },
  };
};
