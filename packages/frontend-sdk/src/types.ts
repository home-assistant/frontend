import type {
  EntityStatesChange,
  HassEntityState,
} from "home-assistant-js-websocket";

export type { EntityStatesChange, HassEntityState };

/** Stops a subscription. Calling it more than once does nothing. */
export type Unsubscribe = () => void;

/**
 * All entity states, keyed by entity ID. It can be a `Map` or another object
 * with the same API, so do not check it with `instanceof Map`. It can stay the
 * same object after an entity changes, so do not compare it to detect changes.
 */
export type EntityStates = ReadonlyMap<string, HassEntityState>;
