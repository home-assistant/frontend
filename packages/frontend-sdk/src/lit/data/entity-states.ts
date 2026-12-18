import {
  subscribeAllEntityStates,
  subscribeEntityState,
} from "../../data/entity-states";
import {
  sameEntityIds,
  subscribeEntityStatesRecord,
} from "../../data/entity-states/entity-states-record";
import type { EntityStates, HassEntityState } from "../../types";
import {
  type ConsumeDecorator,
  createConsumeDecorator,
  resolveAtPath,
} from "./consume";

const stringAtPath = (
  host: object,
  path: readonly string[]
): string | undefined => {
  const value = resolveAtPath(host, path);
  return typeof value === "string" ? value : undefined;
};

/**
 * Keeps the field set to the state of the entity whose ID is at
 * `entityIdPath` on the host, like `["_config", "entity"]`. The field is
 * `null` while the entity does not exist, and `undefined` while the states
 * have not loaded yet. Add `@state()` to update the host when the entity
 * changes.
 *
 * @example
 * @state()
 * @consumeEntityState({ entityIdPath: ["_config", "entity"] })
 * private _stateObj?: HassEntityState | null;
 */
export const consumeEntityState = (config: {
  entityIdPath: readonly string[];
}): ConsumeDecorator<HassEntityState | null> =>
  createConsumeDecorator<string, HassEntityState | null>({
    key: (host) => stringAtPath(host, config.entityIdPath),
    subscribe: subscribeEntityState,
  });

/**
 * Like {@link consumeEntityState}, for one or more entity IDs at
 * `entityIdPath`. The field is a record of the entities that exist, keyed by
 * entity ID, or `undefined` while the states have not loaded yet.
 */
export const consumeEntityStates = (config: {
  entityIdPath: readonly string[];
}): ConsumeDecorator<Record<string, HassEntityState>> =>
  createConsumeDecorator<readonly string[], Record<string, HassEntityState>>({
    key: (host) => {
      const value = resolveAtPath(host, config.entityIdPath);
      if (value === undefined || value === null) {
        return undefined;
      }
      return (Array.isArray(value) ? value : [value]).filter(
        (id): id is string => typeof id === "string"
      );
    },
    sameKey: sameEntityIds,
    subscribe: subscribeEntityStatesRecord,
  });

/**
 * Keeps the field set to all entity states and updates the host every time
 * any entity changes, without `@state()`: the field can stay the same object
 * when entities change. Return `false` from `shouldUpdate` to skip an update,
 * for example to only read the states in an event handler.
 *
 * Prefer {@link consumeEntityState} or {@link consumeEntityStates} when you
 * only need a few entities: they update the host far less often.
 */
export const consumeAllEntityStates = (
  config: { shouldUpdate?: (states: EntityStates | undefined) => boolean } = {}
): ConsumeDecorator<EntityStates> =>
  createConsumeDecorator<true, EntityStates>({
    key: () => true,
    subscribe: (host, _key, callback) =>
      subscribeAllEntityStates(host, callback),
    afterAssign: (host, name, states, previousStates) => {
      if (config.shouldUpdate?.(states) ?? true) {
        // Lit compares against the field, which can be the same map, already
        // `undefined` or a private field it cannot read
        host.requestUpdate(name, previousStates, { hasChanged: () => true });
      }
    },
  });
