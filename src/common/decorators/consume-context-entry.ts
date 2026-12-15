import type { Context } from "@lit/context";
import type {
  HassEntityStates,
  HassEntityState,
} from "home-assistant-js-websocket";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
} from "../../types";
import {
  entitiesContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import type { EntityRegistryDisplayEntry } from "../../data/entity/entity_registry";
import type { LocalizeFunc } from "../translations/localize";
import { ensureArray } from "../array/ensure-array";
import { consume } from "./consume";
import { transform } from "./transform";

interface ConsumeEntryConfig {
  entityIdPath: readonly string[];
}

const resolveAtPath = (host: unknown, path: readonly string[]) => {
  let cur: any = host;
  for (const seg of path) {
    if (cur == null) return undefined;
    cur = cur[seg];
  }
  return cur;
};

/** Reuse `previous` when every entry still references the same `HassEntityState`. */
export const preserveUnchangedEntityStatesRecord = <
  T extends Record<string, HassEntityState | undefined>,
>(
  previous: T | undefined,
  next: T
): T => {
  if (!previous) {
    return next;
  }
  const nextKeys = Object.keys(next);
  if (Object.keys(previous).length !== nextKeys.length) {
    return next;
  }
  for (const key of nextKeys) {
    if (previous[key] !== next[key]) {
      return next;
    }
  }
  return previous;
};

/**
 * `@consume({ subscribe: true })` without forced host updates — see
 * {@link consume}. Pair with {@link transform} so an update is scheduled only
 * when the derived value actually changes.
 */
const subscribeContext = <ValueType>(context: Context<unknown, ValueType>) =>
  consume({ context, subscribe: true }) as (
    proto: object,
    propertyKey: string
  ) => void;

const composeDecorator = <T, V>(
  context: Context<unknown, T>,
  watchKey: string | undefined,
  select: (this: unknown, value: T) => V | undefined
) => {
  const transformDec = transform<T, V | undefined>({
    transformer: function (this: unknown, value) {
      return select.call(this, value);
    },
    watch: watchKey ? [watchKey] : [],
  });
  const consumeDec = subscribeContext<T>(context);
  return (proto: any, propertyKey: string) => {
    transformDec(proto, propertyKey);
    consumeDec(proto, propertyKey);
  };
};

/**
 * Consumes `statesContext` and narrows it to the `HassEntityState` for the entity
 * ID found at `entityIdPath` on the host (e.g. `["_config", "entity"]`).
 *
 * The first path segment is watched on the host — changes to it re-run the
 * lookup. Deeper segments are traversed at lookup time and short-circuit on
 * nullish values.
 */
export const consumeEntityState = (config: ConsumeEntryConfig) =>
  composeDecorator<HassEntityStates, HassEntityState>(
    statesContext,
    config.entityIdPath[0],
    function (states) {
      const id = resolveAtPath(this, config.entityIdPath);
      return typeof id === "string" ? states?.[id] : undefined;
    }
  );

/**
 * Like {@link consumeEntityState} but for one or more entity IDs at
 * `entityIdPath` (a string or string array; wrapped with {@link ensureArray}).
 * Resolves to a record keyed by entity ID containing the currently-available
 * entities (missing entities and non-string IDs are filtered out). Returns the
 * previous record when none of the selected entities changed.
 */
export const consumeEntityStates = (config: ConsumeEntryConfig) => {
  const watchKey = config.entityIdPath[0];
  const buildRecord = function (this: unknown, states: HassEntityStates) {
    const ids = ensureArray(resolveAtPath(this, config.entityIdPath));
    if (!ids || !states) return undefined;
    const result: Record<string, HassEntityState> = {};
    for (const id of ids) {
      if (typeof id !== "string") continue;
      const state = states[id];
      if (state !== undefined) result[id] = state;
    }
    return result;
  };

  return (proto: unknown, propertyKey: string) => {
    const key = String(propertyKey);
    const transformDec = transform<
      HassEntityStates,
      Record<string, HassEntityState> | undefined
    >({
      transformer: function (this: unknown, states: HassEntityStates) {
        const next = buildRecord.call(this, states);
        if (next === undefined) {
          return undefined;
        }
        const previous = (this as Record<string, unknown>)[
          `__transform_${key}`
        ] as Record<string, HassEntityState> | undefined;
        return preserveUnchangedEntityStatesRecord(previous, next);
      },
      watch: watchKey ? [watchKey] : [],
    });
    const consumeDec = subscribeContext<HassEntityStates>(statesContext);
    transformDec(proto as never, propertyKey);
    consumeDec(proto as never, propertyKey);
  };
};

/**
 * Consumes `statesContext` and narrows it to the entities matching `filter`.
 * Returns the previous record when no matching entity was added, removed or
 * changed, so the host only rerenders for matching entities.
 *
 * While `when` returns false, the states are not scanned and the previous
 * record is kept. List the host properties that `filter` or `when` read in
 * `watch` to re-run against the latest states when they change.
 */
export const consumeFilteredStates =
  <Host = unknown>(config: {
    filter: (
      entityId: string,
      stateObj: HassEntityState,
      host: Host
    ) => boolean;
    when?: (host: Host) => boolean;
    watch?: readonly PropertyKey[];
  }) =>
  (proto: unknown, propertyKey: string) => {
    const transformDec = transform<HassEntityStates, HassEntityStates>({
      transformer: function (this: Host, states) {
        const previous = (this as Record<string, unknown>)[
          `__transform_${propertyKey}`
        ] as HassEntityStates | undefined;
        if (config.when && !config.when(this)) {
          return previous ?? {};
        }
        const next: HassEntityStates = {};
        for (const [entityId, stateObj] of Object.entries(states ?? {})) {
          if (config.filter(entityId, stateObj, this)) {
            next[entityId] = stateObj;
          }
        }
        return preserveUnchangedEntityStatesRecord(previous, next);
      },
      watch: [...(config.watch ?? [])],
    });
    const consumeDec = subscribeContext<HassEntityStates>(statesContext);
    transformDec(proto as never, propertyKey);
    consumeDec(proto as never, propertyKey);
  };

/**
 * Consumes `entitiesContext` and narrows it to the
 * `EntityRegistryDisplayEntry` for the entity ID found at `entityIdPath` on
 * the host. See {@link consumeEntityState} for semantics.
 */
export const consumeEntityRegistryEntry = (config: ConsumeEntryConfig) =>
  composeDecorator<HomeAssistant["entities"], EntityRegistryDisplayEntry>(
    entitiesContext,
    config.entityIdPath[0],
    function (entities) {
      const id = resolveAtPath(this, config.entityIdPath);
      return typeof id === "string" ? entities?.[id] : undefined;
    }
  );

/**
 * Consumes `internationalizationContext` and narrows it to the `localize`
 * function. No host watching is needed — the decorated property updates
 * whenever `localize` changes.
 */
export const consumeLocalize = () =>
  composeDecorator<HomeAssistantInternationalization, LocalizeFunc>(
    internationalizationContext,
    undefined,
    (i18n) => i18n?.localize
  );
