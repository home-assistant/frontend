import type { Unsubscribe } from "../../types";
import type { CollectionChange } from "./change";

/** What all hubs of the frontend have in common. */
export interface Hub<T> {
  /**
   * Whether the entries have loaded. The hub calls every subscriber once they
   * have.
   */
  readonly ready: boolean;
  get(id: string): T | undefined;
  /** Calls `callback` with all entries and what changed, when any changes. */
  subscribe(
    callback: (
      entries: ReadonlyMap<string, T>,
      change: CollectionChange<T>
    ) => void
  ): Unsubscribe;
}

/** How to find and read the hub of a collection. */
export interface HubAccess<T, H extends Hub<T>> {
  readonly context: string;
  /** Checked at runtime, because a frontend can have no hub or another one. */
  readonly isHub: (value: unknown) => value is H;
  readonly entries: (hub: H) => ReadonlyMap<string, T>;
  readonly subscribeIds: (
    hub: H,
    ids: readonly string[],
    callback: () => void
  ) => Unsubscribe;
}

/**
 * Where the frontend provides a collection, like the entity states or a
 * registry: as a context with a record of all entries, and for some as a hub,
 * which is preferred. Custom elements get the same from both, so a collection
 * can get a hub without a change to the API of the SDK. The source is picked
 * once, when an element subscribes.
 */
export interface CollectionSource<T, H extends Hub<T> = Hub<T>> {
  readonly recordContext: string;
  readonly hub?: HubAccess<T, H>;
}

/** Whether `value` has the members of {@link Hub}. */
export const hasHubMembers = (value: unknown): boolean => {
  const hub = value as Partial<Hub<unknown>> | null | undefined;
  return (
    typeof hub?.ready === "boolean" &&
    typeof hub.get === "function" &&
    typeof hub.subscribe === "function"
  );
};
