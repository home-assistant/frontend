import type { HassEntityStates } from "home-assistant-js-websocket";
import { getOwn } from "../../common/get-own";
import { isolateCallback } from "../../common/isolate-callback";
import { subscribeSelection } from "../../common/subscribe-selection";
import {
  usesHub,
  subscribeHubAllEntityStates,
  subscribeHubEntityState,
} from "./hub";
import { subscribeStatesContext, toEntityStates } from "./states-context";
import { diffEntityStates, REPLACED } from "./change";
import type {
  EntityStates,
  EntityStatesChange,
  HassEntityState,
  Unsubscribe,
} from "../../types";

// Older Home Assistant versions have no entity states hub, only the `states`
// context. The functions below pick the source once, when they subscribe.

/**
 * Subscribes to the state of an entity. `callback` runs right away and then
 * only when this entity changes. It gets `undefined` while the entity does
 * not exist, and `null` while Home Assistant has not loaded the states yet or
 * `host` is not inside Home Assistant.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 *
 * @example
 * const unsubscribe = subscribeEntityState(this, {
 *   entityId: "light.kitchen",
 *   callback: (stateObj) => this.#render(stateObj),
 * });
 */
export const subscribeEntityState = (
  host: Element,
  {
    entityId,
    callback,
  }: {
    entityId: string;
    callback: (state: HassEntityState | null | undefined) => void;
  }
): Unsubscribe => {
  const onState = isolateCallback(callback);
  return usesHub(host)
    ? subscribeSelection<
        HassEntityState | null | undefined,
        HassEntityState | null | undefined
      >(
        (onValue) => subscribeHubEntityState(host, entityId, onValue),
        (state) => state,
        onState
      )
    : subscribeSelection<
        HassEntityStates | null,
        HassEntityState | null | undefined
      >(
        (onValue) => subscribeStatesContext(host, onValue),
        (states) => (states ? getOwn(states, entityId) : null),
        onState
      );
};

/**
 * Subscribes to all entity states. `callback` runs right away and then every
 * time any entity changes, with `null` while Home Assistant has not loaded
 * the states yet. `change` lists the entities that changed, mapped to their
 * previous state, or has `replace` set when all states are new. Prefer
 * {@link subscribeEntityState} when you only need a few entities: it runs far
 * less often.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 *
 * @example
 * const unsubscribe = subscribeAllEntityStates(this, {
 *   callback: (states, change) => {
 *     if (change.replace || change.changed.has("light.kitchen")) {
 *       this.#render(states);
 *     }
 *   },
 * });
 */
export const subscribeAllEntityStates = (
  host: Element,
  {
    callback,
  }: {
    callback: (states: EntityStates | null, change: EntityStatesChange) => void;
  }
): Unsubscribe => {
  const onStates = isolateCallback(callback);
  if (usesHub(host)) {
    return subscribeHubAllEntityStates(host, onStates);
  }
  let previous: HassEntityStates | null = null;
  return subscribeSelection<HassEntityStates | null, HassEntityStates | null>(
    (onValue) => subscribeStatesContext(host, onValue),
    (states) => states,
    (states) => {
      const change =
        previous && states ? diffEntityStates(previous, states) : REPLACED;
      previous = states;
      onStates(toEntityStates(states), change);
    }
  );
};
