import { sameItems, sameRecord } from "../../common/compare";
import type { EntityRegistryDisplayEntry } from "../../types";
import { ElementSubscription } from "../collection/element-subscription";
import {
  subscribeEntries,
  subscribeEntry,
  subscribeFiltered,
} from "../collection/subscribe";
import type { EntityRegistryFilter } from "./index";
import { ENTITY_REGISTRY } from "./source";

type EntriesRecord = Record<string, EntityRegistryDisplayEntry>;

/**
 * Keeps a subscription to the entity registry entry of one entity while your
 * element is connected, like `EntityStateSubscription` does for its state.
 * `callback` gets the same values as with `subscribeEntityRegistryEntry`.
 */
export class EntityRegistryEntrySubscription extends ElementSubscription<
  string,
  EntityRegistryDisplayEntry | null
> {
  public constructor(
    host: Element,
    callback: (entry: EntityRegistryDisplayEntry | null | undefined) => void
  ) {
    super(
      host,
      {
        subscribe: (subscriptionHost, entityId, onEntry) =>
          subscribeEntry(ENTITY_REGISTRY, subscriptionHost, entityId, onEntry),
      },
      callback
    );
  }

  /** `undefined` stops the subscription, and `callback` gets `undefined`. */
  public setEntityId(entityId: string | undefined): void {
    this.setKey(entityId);
  }
}

/**
 * Like {@link EntityRegistryEntrySubscription}, for several entities.
 * `callback` gets a record of the entries that exist, keyed by entity ID, or
 * `null` while the registry has not loaded yet.
 */
export class EntityRegistryEntriesSubscription extends ElementSubscription<
  readonly string[],
  EntriesRecord | null
> {
  public constructor(
    host: Element,
    callback: (entries: EntriesRecord | null | undefined) => void
  ) {
    super(
      host,
      {
        subscribe: (subscriptionHost, entityIds, onEntries) =>
          subscribeEntries(
            ENTITY_REGISTRY,
            subscriptionHost,
            entityIds,
            onEntries
          ),
        sameKey: sameItems,
      },
      callback
    );
  }

  public setEntityIds(entityIds: readonly string[] | undefined): void {
    // A copy, so changing the array later is not mistaken for the same IDs
    this.setKey(entityIds && [...entityIds]);
  }
}

/**
 * Keeps a subscription to the entity registry entries a filter matches while
 * your element is connected. `callback` gets the same values as with
 * `subscribeFilteredEntityRegistryEntries`, but not when a new filter matches
 * the same entries.
 */
export class FilteredEntityRegistryEntriesSubscription extends ElementSubscription<
  EntityRegistryFilter,
  EntriesRecord | null
> {
  public constructor(
    host: Element,
    callback: (entries: EntriesRecord | null | undefined) => void
  ) {
    super(
      host,
      {
        subscribe: (subscriptionHost, filter, onEntries) =>
          subscribeFiltered(
            ENTITY_REGISTRY,
            subscriptionHost,
            filter,
            onEntries
          ),
        sameValue: sameRecord,
      },
      callback
    );
  }

  /**
   * A new function filters all entries again, the same function does nothing.
   * `undefined` stops the subscription, and `callback` gets `undefined`.
   */
  public setFilter(filter: EntityRegistryFilter | undefined): void {
    this.setKey(filter);
  }
}
