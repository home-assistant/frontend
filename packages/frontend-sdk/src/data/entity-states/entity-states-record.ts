import { sameRecord } from "../../common/compare";
import { getOwn } from "../../common/get-own";
import { isolateCallback } from "../../common/isolate-callback";
import type { HassEntityState, Unsubscribe } from "../../types";
import { type ReadEntityState, subscribeHubEntities, usesHub } from "./hub";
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

export const subscribeEntityStatesRecord = (
  host: Element,
  entityIds: readonly string[],
  callback: (states: EntityStatesRecord | null) => void
): Unsubscribe => {
  const ids = [...new Set(entityIds)];
  const onStates = isolateCallback(callback);
  let initialized = false;
  let last: EntityStatesRecord | null = null;
  const emit = (read: ReadEntityState | null) => {
    const next = read ? buildRecord(ids, read) : null;
    if (initialized && sameRecord(last, next)) {
      return;
    }
    initialized = true;
    // A copy, so a card that changes its record does not change what the
    // next update is compared with
    last = next && { ...next };
    onStates(next);
  };
  return usesHub(host)
    ? subscribeHubEntities(host, ids, emit)
    : subscribeStatesContext(host, (states) =>
        emit(states ? (entityId) => getOwn(states, entityId) : null)
      );
};
