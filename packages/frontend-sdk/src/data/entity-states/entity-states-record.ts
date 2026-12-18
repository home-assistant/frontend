import { getOwn } from "../../common/get-own";
import { isolateCallback } from "../../common/isolate-callback";
import type { HassEntityState, Unsubscribe } from "../../types";
import { getHub, type ReadEntityState, subscribeHubEntities } from "./hub";
import { subscribeStatesContext } from "./states-context";

type EntityStatesRecord = Record<string, HassEntityState>;

const buildRecord = (
  entityIds: readonly string[],
  read: ReadEntityState
): EntityStatesRecord => {
  const record: EntityStatesRecord = {};
  for (const entityId of entityIds) {
    const state = read(entityId);
    if (state) {
      record[entityId] = state;
    }
  }
  return record;
};

const isSameRecord = (
  a: EntityStatesRecord | undefined,
  b: EntityStatesRecord | undefined
): boolean => {
  if (!a || !b) {
    return a === b;
  }
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((entityId) => a[entityId] === b[entityId])
  );
};

export const sameEntityIds = (
  a: readonly string[],
  b: readonly string[]
): boolean => a.length === b.length && a.every((id, index) => id === b[index]);

export const subscribeEntityStatesRecord = (
  host: Element,
  entityIds: readonly string[],
  callback: (states: EntityStatesRecord | undefined) => void
): Unsubscribe => {
  const ids = [...new Set(entityIds)];
  const onStates = isolateCallback(callback);
  let initialized = false;
  let last: EntityStatesRecord | undefined;
  const emit = (read: ReadEntityState | undefined) => {
    const next = read ? buildRecord(ids, read) : undefined;
    if (initialized && isSameRecord(last, next)) {
      return;
    }
    initialized = true;
    last = next;
    onStates(next);
  };
  return getHub(host)
    ? subscribeHubEntities(host, ids, emit)
    : subscribeStatesContext(host, (states) =>
        emit(states ? (entityId) => getOwn(states, entityId) : undefined)
      );
};
