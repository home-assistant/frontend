import type {
  EntityStates,
  EntityStatesChange,
  HassEntityState,
  Unsubscribe,
} from "../../types";
import {
  type CollectionSource,
  hasHubMembers,
  type Hub,
} from "../collection/source";
import { CONTEXT_KEYS } from "../context/keys";

/**
 * The entity states hub the frontend provides as the `entityStatesHub`
 * context. The frontend implements this interface, so changing it breaks
 * custom elements: only add to it. Custom elements use `subscribeEntityState`
 * instead of the hub.
 *
 * The SDK still checks for it at runtime, because older frontends have no hub
 * and the SDK falls back to the `states` context there.
 */
export interface EntityStatesHub extends Hub<HassEntityState> {
  /** All entity states. The frontend changes this map in place. */
  readonly states: EntityStates;
  subscribe(
    callback: (states: EntityStates, change: EntityStatesChange) => void
  ): Unsubscribe;
  /** Calls `callback` only when one of these entities changes. */
  subscribeEntities(
    entityIds: Iterable<string>,
    callback: () => void
  ): Unsubscribe;
}

export const ENTITY_STATES: CollectionSource<HassEntityState, EntityStatesHub> =
  {
    recordContext: CONTEXT_KEYS.states,
    hub: {
      context: CONTEXT_KEYS.entityStatesHub,
      isHub: (value): value is EntityStatesHub => {
        const hub = value as Partial<EntityStatesHub>;
        return (
          hasHubMembers(value) &&
          typeof hub.subscribeEntities === "function" &&
          typeof hub.states?.values === "function"
        );
      },
      entries: (hub) => hub.states,
      subscribeIds: (hub, ids, callback) =>
        hub.subscribeEntities(ids, callback),
    },
  };
