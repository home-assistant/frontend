import { sameRecord } from "../../common/compare";
import { updateFilteredRecord } from "../../common/filtered-record";
import { getOwn } from "../../common/get-own";
import { isolateCallback } from "../../common/isolate-callback";
import { subscribeSelection } from "../../common/subscribe-selection";
import type { Unsubscribe } from "../../types";
import { subscribeContext } from "../context/request";
import { type CollectionChange, diffRecords, REPLACED } from "./change";
import {
  findHub,
  type ReadEntry,
  subscribeHubAll,
  subscribeHubEntries,
} from "./hub";
import { RecordMap } from "./record-map";
import type { CollectionSource, Hub } from "./source";

/**
 * `callback` gets `null` while the record has not loaded, or when no provider
 * answers, because `host` is not inside Home Assistant's element tree.
 */
const subscribeRecord = <T, H extends Hub<T>>(
  source: CollectionSource<T, H>,
  host: Element,
  callback: (record: Record<string, T> | null) => void
): Unsubscribe => {
  let answered = false;
  const unsubscribe = subscribeContext<Record<string, T> | null | undefined>(
    host,
    source.recordContext,
    (record) => {
      answered = true;
      // Home Assistant provides `null` until the record has loaded
      callback(record ?? null);
    }
  );
  if (!answered) {
    callback(null);
  }
  return unsubscribe;
};

export const subscribeEntry = <T, H extends Hub<T>>(
  source: CollectionSource<T, H>,
  host: Element,
  id: string,
  callback: (entry: T | null | undefined) => void
): Unsubscribe => {
  const onEntry = isolateCallback(callback);
  const hub = findHub(source, host);
  return hub
    ? subscribeSelection<T | null | undefined, T | null | undefined>(
        (onValue) =>
          subscribeHubEntries(hub, host, [id], (read) =>
            onValue(read ? read(id) : null)
          ),
        (entry) => entry,
        onEntry
      )
    : subscribeSelection<Record<string, T> | null, T | null | undefined>(
        (onValue) => subscribeRecord(source, host, onValue),
        (record) => (record ? getOwn(record, id) : null),
        onEntry
      );
};

const pickEntries = <T>(
  ids: readonly string[],
  read: ReadEntry<T>
): Record<string, T> => {
  const record: Record<string, T> = {};
  for (const id of ids) {
    const entry = read(id);
    if (entry) {
      record[id] = entry;
    }
  }
  return record;
};

export const subscribeEntries = <T, H extends Hub<T>>(
  source: CollectionSource<T, H>,
  host: Element,
  ids: readonly string[],
  callback: (entries: Record<string, T> | null) => void
): Unsubscribe => {
  const uniqueIds = [...new Set(ids)];
  const onEntries = isolateCallback(callback);
  let initialized = false;
  let last: Record<string, T> | null = null;
  const emit = (read: ReadEntry<T> | null) => {
    const next = read ? pickEntries(uniqueIds, read) : null;
    if (initialized && sameRecord(last, next)) {
      return;
    }
    initialized = true;
    // A copy, so a card that changes its record does not change what the
    // next update is compared with
    last = next && { ...next };
    onEntries(next);
  };
  const hub = findHub(source, host);
  return hub
    ? subscribeHubEntries(hub, host, uniqueIds, emit)
    : subscribeRecord(source, host, (record) =>
        emit(record ? (id) => getOwn(record, id) : null)
      );
};

export const subscribeAll = <T, H extends Hub<T>>(
  source: CollectionSource<T, H>,
  host: Element,
  callback: (
    entries: ReadonlyMap<string, T> | null,
    change: CollectionChange<T>
  ) => void
): Unsubscribe => {
  const onEntries = isolateCallback(callback);
  const hub = findHub(source, host);
  if (hub) {
    return subscribeHubAll(hub, host, onEntries);
  }
  let previous: Record<string, T> | null = null;
  return subscribeSelection<Record<string, T> | null, Record<string, T> | null>(
    (onValue) => subscribeRecord(source, host, onValue),
    (record) => record,
    (record) => {
      const change =
        previous && record ? diffRecords(previous, record) : REPLACED;
      previous = record;
      onEntries(record && new RecordMap(record), change);
    }
  );
};

export const subscribeFiltered = <T, H extends Hub<T>>(
  source: CollectionSource<T, H>,
  host: Element,
  filter: (id: string, entry: T) => boolean,
  callback: (entries: Record<string, T> | null) => void
): Unsubscribe => {
  const onEntries = isolateCallback(callback);
  let initialized = false;
  let filtered = false;
  let last: Record<string, T> | null = null;
  return subscribeAll(source, host, (entries, change) => {
    let next: Record<string, T> | null = null;
    if (entries) {
      // After `filter` threw, the record can miss a change, so filter all
      // entries again
      const wasFiltered = filtered;
      filtered = false;
      next = updateFilteredRecord(
        last,
        entries,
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
    onEntries(next);
  });
};
