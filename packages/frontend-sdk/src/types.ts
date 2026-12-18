import type {
  EntityStatesChange as WebSocketEntityStatesChange,
  HassEntityState,
} from "home-assistant-js-websocket";

export type { HassEntityState };

/**
 * What changed since the last call: `changed` maps the IDs of the entities
 * that changed, were added or were removed to their previous state. `replace`
 * is `true` when all states are new, and `changed` is empty then. Other
 * elements get the same object, so do not change it.
 */
export type EntityStatesChange = Readonly<WebSocketEntityStatesChange>;

/** Stops a subscription. Calling it more than once does nothing. */
export type Unsubscribe = () => void;

/**
 * All entity states, keyed by entity ID. It can be a `Map` or another object
 * with the same API, so do not check it with `instanceof Map`. It can stay the
 * same object after an entity changes, so do not compare it to detect changes.
 */
export type EntityStates = ReadonlyMap<string, HassEntityState>;
