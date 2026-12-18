import type { HassEntityStates } from "home-assistant-js-websocket";
import { getOwn } from "../../common/get-own";
import { isolateCallback } from "../../common/isolate-callback";
import { subscribeSelection } from "../../common/subscribe-selection";
import {
  getHub,
  subscribeHubAllEntityStates,
  subscribeHubEntityState,
} from "./hub";
import { subscribeStatesContext, toEntityStates } from "./states-context";
import type { EntityStates, HassEntityState, Unsubscribe } from "../../types";

// Older Home Assistant versions have no entity states hub, only the `states`
// context. The functions below pick the source once, when they subscribe.

/**
 * Subscribes to the state of an entity. `callback` runs right away and then
 * only when this entity changes. It gets `null` while the entity does not
 * exist, and `undefined` while Home Assistant has not loaded the states yet or
 * `host` is not inside Home Assistant.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 */
export const subscribeEntityState = (
  host: Element,
  entityId: string,
  callback: (state: HassEntityState | null | undefined) => void
): Unsubscribe => {
  const onState = isolateCallback(callback);
  return getHub(host)
    ? subscribeSelection<
        HassEntityState | null | undefined,
        HassEntityState | null | undefined
      >(
        (onValue) => subscribeHubEntityState(host, entityId, onValue),
        (state) => state,
        onState
      )
    : subscribeSelection<
        HassEntityStates | undefined,
        HassEntityState | null | undefined
      >(
        (onValue) => subscribeStatesContext(host, onValue),
        (states) => (states ? (getOwn(states, entityId) ?? null) : undefined),
        onState
      );
};

/**
 * Subscribes to all entity states. `callback` runs right away and then every
 * time any entity changes, with `undefined` while Home Assistant has not
 * loaded the states yet. Prefer {@link subscribeEntityState} when you only
 * need a few entities: it runs far less often.
 *
 * `host` must be connected to the document, and the subscription should be
 * stopped when it disconnects.
 */
export const subscribeAllEntityStates = (
  host: Element,
  callback: (states: EntityStates | undefined) => void
): Unsubscribe => {
  const onStates = isolateCallback(callback);
  return getHub(host)
    ? subscribeHubAllEntityStates(host, onStates)
    : subscribeSelection<
        HassEntityStates | undefined,
        HassEntityStates | undefined
      >(
        (onValue) => subscribeStatesContext(host, onValue),
        (states) => states,
        (states) => onStates(toEntityStates(states))
      );
};
