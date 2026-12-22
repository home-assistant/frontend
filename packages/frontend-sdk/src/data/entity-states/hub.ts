import { CONTEXT_KEYS } from "../context/keys";
import { queryContext, subscribeContext } from "../context/request";
import type {
  EntityStates,
  EntityStatesChange,
  HassEntityState,
  Unsubscribe,
} from "../../types";
import { REPLACED } from "./change";

/**
 * The entity states hub the frontend provides as the `entityStatesHub`
 * context. The frontend implements this interface, so changing it breaks
 * custom elements: only add to it. Custom elements use `subscribeEntityState`
 * instead of the hub.
 *
 * The SDK still checks for it at runtime, because older frontends have no hub
 * and the SDK falls back to the `states` context there.
 */
export interface EntityStatesHub {
  /**
   * Whether the states have loaded. The hub calls every subscriber once they
   * have.
   */
  readonly ready: boolean;
  /** All entity states. The frontend changes this map in place. */
  readonly states: EntityStates;
  get(entityId: string): HassEntityState | undefined;
  /** Calls `callback` with the states and what changed, when any entity changes. */
  subscribe(
    callback: (states: EntityStates, change: EntityStatesChange) => void
  ): Unsubscribe;
  /** Calls `callback` only when one of these entities changes. */
  subscribeEntities(
    entityIds: Iterable<string>,
    callback: () => void
  ): Unsubscribe;
}

const isHub = (value: unknown): value is EntityStatesHub => {
  const hub = value as Partial<EntityStatesHub> | undefined;
  return (
    typeof hub?.ready === "boolean" &&
    typeof hub.get === "function" &&
    typeof hub.subscribe === "function" &&
    typeof hub.subscribeEntities === "function" &&
    typeof hub.states?.values === "function"
  );
};

/**
 * Whether to read from the hub. Home Assistant provides the hub context
 * before it has connected, without a value, so an element added that early
 * still uses the hub and gets `null` until it comes.
 */
export const usesHub = (host: Element): boolean => {
  const query = queryContext<unknown>(host, CONTEXT_KEYS.entityStatesHub);
  return (
    query.found &&
    (query.value === undefined || query.value === null || isHub(query.value))
  );
};

const subscribeHubContext = (
  host: Element,
  subscribeToHub: (hub: EntityStatesHub) => Unsubscribe,
  onInvalid: () => void
): Unsubscribe => {
  let generation = 0;
  let unsubscribeData: Unsubscribe | undefined;
  const unsubscribeHub = subscribeContext<unknown>(
    host,
    CONTEXT_KEYS.entityStatesHub,
    (hub) => {
      const current = ++generation;
      unsubscribeData?.();
      unsubscribeData = undefined;
      if (!isHub(hub)) {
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

export type ReadEntityState = (entityId: string) => HassEntityState | undefined;

/**
 * `callback` gets a function that reads the states, or `null` while there is
 * no hub or its states have not loaded.
 */
export const subscribeHubEntities = (
  host: Element,
  entityIds: readonly string[],
  callback: (read: ReadEntityState | null) => void
): Unsubscribe =>
  subscribeHubContext(
    host,
    (hub) => {
      // The hub can still call a listener that another one just removed
      let active = true;
      const read: ReadEntityState = (entityId) => hub.get(entityId);
      const emit = () => {
        if (active) {
          callback(hub.ready ? read : null);
        }
      };
      const unsubscribes = [hub.subscribeEntities(entityIds, emit)];
      if (!hub.ready && entityIds.length === 0) {
        // The hub tells entity listeners when the states load, and an empty
        // list has none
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

export const subscribeHubEntityState = (
  host: Element,
  entityId: string,
  callback: (state: HassEntityState | null | undefined) => void
): Unsubscribe =>
  subscribeHubEntities(host, [entityId], (read) =>
    callback(read ? read(entityId) : null)
  );

/**
 * The hub's states stay the same object, so `callback` runs on every change
 * instead of only when the object changes.
 */
export const subscribeHubAllEntityStates = (
  host: Element,
  callback: (states: EntityStates | null, change: EntityStatesChange) => void
): Unsubscribe =>
  subscribeHubContext(
    host,
    (hub) => {
      let active = true;
      const emit = (change: EntityStatesChange) => {
        if (active) {
          callback(hub.ready ? hub.states : null, change);
        }
      };
      const unsubscribe = hub.subscribe((_states, change) => emit(change));
      emit(REPLACED);
      return () => {
        active = false;
        unsubscribe();
      };
    },
    () => callback(null, REPLACED)
  );
