import type { Context } from "@lit/context";
import type { ReactiveElement } from "lit";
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

type HostRecord = Record<string, unknown>;

// `consume` with a `transform` that receives the host and the field's
// previous value, so callers can keep the old result when nothing changed.
const consumeTransformed =
  <T, V>(
    context: Context<unknown, T>,
    watch: PropertyKey[],
    select: (value: T, host: HostRecord, previous: V | undefined) => V
  ) =>
  (proto: object, propertyKey: string): void => {
    consume({
      context,
      subscribe: true,
      transform: function (value) {
        const host = this as unknown as HostRecord;
        return select(value, host, host[propertyKey] as V | undefined);
      },
      watch,
    })(proto as ReactiveElement, propertyKey);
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
  consumeTransformed<HassEntityStates, HassEntityState | undefined>(
    statesContext,
    config.entityIdPath.slice(0, 1),
    (states, host) => {
      const id = resolveAtPath(host, config.entityIdPath);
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
export const consumeEntityStates = (config: ConsumeEntryConfig) =>
  consumeTransformed<
    HassEntityStates,
    Record<string, HassEntityState> | undefined
  >(
    statesContext,
    config.entityIdPath.slice(0, 1),
    (states, host, previous) => {
      const ids = ensureArray(resolveAtPath(host, config.entityIdPath));
      if (!ids || !states) return undefined;
      const next: Record<string, HassEntityState> = {};
      for (const id of ids) {
        if (typeof id !== "string") continue;
        const state = states[id];
        if (state !== undefined) next[id] = state;
      }
      return preserveUnchangedEntityStatesRecord(previous, next);
    }
  );

/**
 * Consumes `statesContext` and narrows it to the entities matching `filter`.
 * Returns the previous record when no matching entity was added, removed or
 * changed, so the host only rerenders for matching entities.
 *
 * While `when` returns false, the states are not scanned and the previous
 * record is kept. List the host properties that `filter` or `when` read in
 * `watch` to re-run against the latest states when they change.
 */
export const consumeStates = <Host = unknown>(config: {
  filter: (entityId: string, stateObj: HassEntityState, host: Host) => boolean;
  when?: (host: Host) => boolean;
  watch?: readonly PropertyKey[];
}) =>
  consumeTransformed<HassEntityStates, HassEntityStates>(
    statesContext,
    [...(config.watch ?? [])],
    (states, record, previous) => {
      const host = record as Host;
      if (config.when && !config.when(host)) {
        return previous ?? {};
      }
      const next: HassEntityStates = {};
      for (const [entityId, stateObj] of Object.entries(states ?? {})) {
        if (config.filter(entityId, stateObj, host)) {
          next[entityId] = stateObj;
        }
      }
      return preserveUnchangedEntityStatesRecord(previous, next);
    }
  );

/**
 * Consumes `entitiesContext` and narrows it to the
 * `EntityRegistryDisplayEntry` for the entity ID found at `entityIdPath` on
 * the host. See {@link consumeEntityState} for semantics.
 */
export const consumeEntityRegistryEntry = (config: ConsumeEntryConfig) =>
  consumeTransformed<
    HomeAssistant["entities"],
    EntityRegistryDisplayEntry | undefined
  >(entitiesContext, config.entityIdPath.slice(0, 1), (entities, host) => {
    const id = resolveAtPath(host, config.entityIdPath);
    return typeof id === "string" ? entities?.[id] : undefined;
  });

/**
 * Consumes `internationalizationContext` and narrows it to the `localize`
 * function. No host watching is needed — the decorated property updates
 * whenever `localize` changes.
 */
export const consumeLocalize = () =>
  consumeTransformed<HomeAssistantInternationalization, LocalizeFunc>(
    internationalizationContext,
    [],
    (i18n) => i18n?.localize
  );
