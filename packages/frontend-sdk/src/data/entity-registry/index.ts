import type {
  EntityRegistryChange,
  EntityRegistryDisplayEntry,
  EntityRegistryEntries,
  Unsubscribe,
} from "../../types";
import {
  subscribeAll,
  subscribeEntry,
  subscribeFiltered,
} from "../collection/subscribe";
import { ENTITY_REGISTRY } from "./source";

/** Whether an entry belongs in the filtered entity registry entries. */
export type EntityRegistryFilter = (
  entityId: string,
  entry: EntityRegistryDisplayEntry
) => boolean;

/**
 * Subscribes to the entity registry entry of an entity. `callback` runs right
 * away and then only when this entry changes. It gets `undefined` while the
 * entity has no entry, which does not mean it has no state, and `null` while
 * Home Assistant has not loaded the registry yet or `host` is not inside Home
 * Assistant.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 *
 * @example
 * const unsubscribe = subscribeEntityRegistryEntry(this, {
 *   entityId: "light.kitchen",
 *   callback: (entry) => this.#render(entry?.device_id),
 * });
 */
export const subscribeEntityRegistryEntry = (
  host: Element,
  {
    entityId,
    callback,
  }: {
    entityId: string;
    callback: (entry: EntityRegistryDisplayEntry | null | undefined) => void;
  }
): Unsubscribe => subscribeEntry(ENTITY_REGISTRY, host, entityId, callback);

/**
 * Subscribes to all entity registry entries. `callback` runs right away and
 * then every time any entry changes, with `null` while Home Assistant has not
 * loaded the registry yet. `change` lists the entries that changed, mapped to
 * their previous entry, or has `replace` set when all entries are new. Prefer
 * {@link subscribeEntityRegistryEntry} or
 * {@link subscribeFilteredEntityRegistryEntries} when you do not need all of
 * them.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 */
export const subscribeAllEntityRegistryEntries = (
  host: Element,
  {
    callback,
  }: {
    callback: (
      entries: EntityRegistryEntries | null,
      change: EntityRegistryChange
    ) => void;
  }
): Unsubscribe => subscribeAll(ENTITY_REGISTRY, host, callback);

/**
 * Subscribes to the entity registry entries that `filter` matches. `callback`
 * runs right away with a record of them keyed by entity ID, or `null` while
 * Home Assistant has not loaded the registry yet. After that it runs only when
 * a matching entry was added, removed or changed.
 *
 * `filter` runs for every entry when the registry loads, and after that only
 * for the entries that changed. To filter differently, subscribe again.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 *
 * @example
 * const unsubscribe = subscribeFilteredEntityRegistryEntries(this, {
 *   filter: (_entityId, entry) => entry.device_id === deviceId,
 *   callback: (entries) => this.#render(entries),
 * });
 */
export const subscribeFilteredEntityRegistryEntries = (
  host: Element,
  {
    filter,
    callback,
  }: {
    filter: EntityRegistryFilter;
    callback: (
      entries: Record<string, EntityRegistryDisplayEntry> | null
    ) => void;
  }
): Unsubscribe => subscribeFiltered(ENTITY_REGISTRY, host, filter, callback);
