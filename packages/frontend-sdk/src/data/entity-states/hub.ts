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

const queryHub = (host: Element): unknown => {
  const query = queryContext<unknown>(host, CONTEXT_KEYS.entityStatesHub);
  return query.found ? query.value : undefined;
};

export const getHub = (host: Element): EntityStatesHub | undefined => {
  const hub = queryHub(host);
  return isHub(hub) ? hub : undefined;
};

const subscribeHubContext = (
  host: Element,
  subscribeToHub: (hub: EntityStatesHub) => Unsubscribe,
  onInvalid: () => void
): Unsubscribe => {
  let active = true;
  let unsubscribeData: Unsubscribe | undefined;
  const unsubscribeHub = subscribeContext<unknown>(
    host,
    CONTEXT_KEYS.entityStatesHub,
    (hub) => {
      unsubscribeData?.();
      unsubscribeData = undefined;
      if (!isHub(hub)) {
        onInvalid();
        return;
      }
      const unsubscribe = subscribeToHub(hub);
      // The callback can unsubscribe while the new hub subscribes
      if (active) {
        unsubscribeData = unsubscribe;
      } else {
        unsubscribe();
      }
    }
  );
  return () => {
    active = false;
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
      const read: ReadEntityState = (entityId) => hub.get(entityId);
      const emit = () => callback(hub.ready ? read : null);
      const unsubscribe = hub.subscribeEntities(entityIds, emit);
      emit();
      return unsubscribe;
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
      const emit = (change: EntityStatesChange) =>
        callback(hub.ready ? hub.states : null, change);
      const unsubscribe = hub.subscribe((_states, change) => emit(change));
      emit(REPLACED);
      return unsubscribe;
    },
    () => callback(null, REPLACED)
  );
