import type { Unsubscribe } from "../../types";
import { queryContext, subscribeContext } from "../context/request";
import { type CollectionChange, REPLACED } from "./change";
import type { CollectionSource, Hub, HubAccess } from "./source";

/**
 * The hub to read from, or `undefined` to read the record. Home Assistant
 * provides the hub context before it has connected, without a value, so an
 * element added that early still uses the hub and gets `null` until it comes.
 */
export const findHub = <T, H extends Hub<T>>(
  { hub }: CollectionSource<T, H>,
  host: Element
): HubAccess<T, H> | undefined => {
  if (!hub) {
    return undefined;
  }
  const query = queryContext<unknown>(host, hub.context);
  return query.found &&
    (query.value === undefined ||
      query.value === null ||
      hub.isHub(query.value))
    ? hub
    : undefined;
};

const subscribeHubContext = <T, H extends Hub<T>>(
  access: HubAccess<T, H>,
  host: Element,
  subscribeToHub: (hub: H) => Unsubscribe,
  onInvalid: () => void
): Unsubscribe => {
  let generation = 0;
  let unsubscribeData: Unsubscribe | undefined;
  const unsubscribeHub = subscribeContext<unknown>(
    host,
    access.context,
    (hub) => {
      const current = ++generation;
      unsubscribeData?.();
      unsubscribeData = undefined;
      if (!access.isHub(hub)) {
        onInvalid();
        return;
      }
      const unsubscribe = subscribeToHub(hub);
      // The first value can unsubscribe, or move the host to another hub,
      // before this subscription returns
      if (current === generation) {
        unsubscribeData = unsubscribe;
      } else {
        unsubscribe();
      }
    }
  );
  return () => {
    generation++;
    unsubscribeData?.();
    unsubscribeData = undefined;
    unsubscribeHub();
  };
};

export type ReadEntry<T> = (id: string) => T | undefined;

/**
 * `callback` gets a function that reads the entries, or `null` while there is
 * no hub or it has not loaded.
 */
export const subscribeHubEntries = <T, H extends Hub<T>>(
  access: HubAccess<T, H>,
  host: Element,
  ids: readonly string[],
  callback: (read: ReadEntry<T> | null) => void
): Unsubscribe =>
  subscribeHubContext(
    access,
    host,
    (hub) => {
      // The hub can still call a listener that another one just removed
      let active = true;
      const read: ReadEntry<T> = (id) => hub.get(id);
      const emit = () => {
        if (active) {
          callback(hub.ready ? read : null);
        }
      };
      const unsubscribes = [access.subscribeIds(hub, ids, emit)];
      if (!hub.ready && ids.length === 0) {
        // The hub tells the listeners of an ID when it has loaded, and an
        // empty list has none
        const unsubscribeReady = hub.subscribe(() => {
          if (hub.ready) {
            unsubscribeReady();
            emit();
          }
        });
        unsubscribes.push(unsubscribeReady);
      }
      emit();
      return () => {
        active = false;
        unsubscribes.forEach((unsubscribe) => unsubscribe());
      };
    },
    () => callback(null)
  );

/**
 * The map of the hub stays the same object, so `callback` runs on every change
 * instead of only when the object changes.
 */
export const subscribeHubAll = <T, H extends Hub<T>>(
  access: HubAccess<T, H>,
  host: Element,
  callback: (
    entries: ReadonlyMap<string, T> | null,
    change: CollectionChange<T>
  ) => void
): Unsubscribe =>
  subscribeHubContext(
    access,
    host,
    (hub) => {
      let active = true;
      const emit = (change: CollectionChange<T>) => {
        if (active) {
          callback(hub.ready ? access.entries(hub) : null, change);
        }
      };
      const unsubscribe = hub.subscribe((_entries, change) => emit(change));
      emit(REPLACED);
      return () => {
        active = false;
        unsubscribe();
      };
    },
    () => callback(null, REPLACED)
  );
