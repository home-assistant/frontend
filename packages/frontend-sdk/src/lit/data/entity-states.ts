import { sameItems, sameRecord } from "../../common/compare";
import {
  subscribeAllEntityStates,
  subscribeEntityState,
} from "../../data/entity-states";
import { REPLACED } from "../../data/entity-states/change";
import { subscribeEntityStatesRecord } from "../../data/entity-states/entity-states-record";
import { subscribeFilteredEntityStates } from "../../data/entity-states/filtered-entity-states";
import type {
  EntityStates,
  EntityStatesChange,
  HassEntityState,
} from "../../types";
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
 * `undefined` while the entity does not exist, and `null` while the states
 * have not loaded yet. Add `@state()` to update the host when the entity
 * changes.
 *
 * The path is read again before every update of the host, so the first
 * property of the path must update the host when it changes, like a
 * `@state()` `_config` that `setConfig` replaces. When the ID changes, the
 * field has the new state in `render`, but not yet in `willUpdate`.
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
    subscribe: (host, entityId, callback) =>
      subscribeEntityState(host, { entityId, callback }),
  });

/**
 * Like {@link consumeEntityState}, for one or more entity IDs at
 * `entityIdPath`. The field is a record of the entities that exist, keyed by
 * entity ID, or `null` while the states have not loaded yet.
 */
export const consumeEntityStates = (config: {
  entityIdPath: readonly string[];
}): ConsumeDecorator<Record<string, HassEntityState> | null> =>
  createConsumeDecorator<
    readonly string[],
    Record<string, HassEntityState> | null
  >({
    key: (host) => {
      const value = resolveAtPath(host, config.entityIdPath);
      if (value === undefined || value === null) {
        return undefined;
      }
      return (Array.isArray(value) ? value : [value]).filter(
        (id): id is string => typeof id === "string"
      );
    },
    sameKey: sameItems,
    subscribe: subscribeEntityStatesRecord,
  });

/**
 * Keeps the field set to all entity states, or `null` while they have not
 * loaded yet, and updates the host every time any entity changes, without
 * `@state()`: the field can stay the same object when entities change.
 *
 * `shouldUpdate` gets the states and the change: the entities that changed,
 * mapped to their previous state, or `replace` when all states are new.
 * Return `false` to skip an update, for example when none of the entities
 * your element shows changed.
 *
 * Prefer {@link consumeEntityState} or {@link consumeEntityStates} when you
 * only need a few entities: they update the host far less often.
 */
export const consumeAllEntityStates = (
  config: {
    shouldUpdate?: (
      states: EntityStates | null,
      change: EntityStatesChange
    ) => boolean;
  } = {}
): ConsumeDecorator<EntityStates | null> => {
  const changes = new WeakMap<object, EntityStatesChange>();
  return createConsumeDecorator<true, EntityStates | null>({
    key: () => true,
    subscribe: (host, _key, callback) =>
      subscribeAllEntityStates(host, {
        callback: (states, change) => {
          // Only for `afterAssign`: a change can hold on to old states
          changes.set(host, change);
          try {
            callback(states);
          } finally {
            changes.delete(host);
          }
        },
      }),
    afterAssign: (host, name, states, previousStates) => {
      const change = changes.get(host) ?? REPLACED;
      if (config.shouldUpdate?.(states ?? null, change) ?? true) {
        // Lit compares against the field, which can be the same map, already
        // `null` or a private field it cannot read
        host.requestUpdate(name, previousStates, { hasChanged: () => true });
      }
    },
  });
};

/**
 * Keeps the field set to a record of the entities that `filter` matches,
 * keyed by entity ID, or `null` while the states have not loaded yet. The
 * record stays the same object until a matching entity is added, removed or
 * changed, so with `@state()` the host only updates for those.
 *
 * `filter` runs for every entity when the states load, and after that only
 * for the entities that changed. While `when` returns `false`, there is no
 * subscription and the field keeps its last value. List the host properties
 * that `filter` or `when` read in `watch`: when one changes, `filter` runs
 * again for all entities. They are checked before every update of the host,
 * so they must update the host when they change.
 *
 * @example
 * @state()
 * @consumeFilteredEntityStates({
 *   filter: (entityId, _stateObj, host: MyCard) =>
 *     entityId.startsWith(`${host._config?.domain}.`),
 *   watch: ["_config"],
 * })
 * private _entities?: Record<string, HassEntityState> | null;
 */
export const consumeFilteredEntityStates = <Host = unknown>(config: {
  filter: (entityId: string, stateObj: HassEntityState, host: Host) => boolean;
  when?: (host: Host) => boolean;
  watch?: readonly PropertyKey[];
}): ConsumeDecorator<Record<string, HassEntityState> | null> =>
  createConsumeDecorator<
    readonly unknown[],
    Record<string, HassEntityState> | null
  >({
    key: (host) =>
      config.when && !config.when(host as Host)
        ? undefined
        : (config.watch ?? []).map(
            (name) => (host as Record<PropertyKey, unknown>)[name]
          ),
    sameKey: sameItems,
    sameValue: sameRecord,
    keepValueWithoutKey: true,
    subscribe: (host, _watched, callback) =>
      subscribeFilteredEntityStates(host, {
        filter: (entityId, stateObj) =>
          config.filter(entityId, stateObj, host as Host),
        callback,
      }),
  });
