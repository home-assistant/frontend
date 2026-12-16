import type { Context } from "@lit/context";
import type {
  HassEntityState,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { ReactiveController, ReactiveElement } from "lit";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
} from "../../types";
import {
  entitiesContext,
  entityStatesHubContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import type { EntityStatesHub } from "../../state/entity-states-hub";
import type { EntityRegistryDisplayEntry } from "../../data/entity/entity_registry";
import type { LocalizeFunc } from "../translations/localize";
import { ensureArray } from "../array/ensure-array";
import { consume, ContextSubscriptionController } from "./consume";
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

class EntityStatesHubController<V> implements ReactiveController {
  private _hub?: EntityStatesHub;

  private _ids?: readonly string[];

  private _synced = false;

  private _unsub?: UnsubscribeFunc;

  constructor(
    private readonly _host: ReactiveElement,
    private readonly _propertyKey: PropertyKey,
    private readonly _resolveIds: (
      host: unknown
    ) => readonly string[] | undefined,
    private readonly _select: (
      hub: EntityStatesHub,
      ids: readonly string[] | undefined,
      previous: V | undefined
    ) => V | undefined
  ) {
    new ContextSubscriptionController(
      _host,
      entityStatesHubContext,
      (hub) => {
        if (hub === this._hub) {
          return;
        }
        this._hub = hub;
        if (hub) {
          this._sync(true);
        } else {
          this._unsub?.();
          this._unsub = undefined;
          this._ids = undefined;
          this._synced = false;
        }
      },
      true
    );
    _host.addController(this);
  }

  public hostUpdate(): void {
    this._sync(false);
  }

  public hostDisconnected(): void {
    this._unsub?.();
    this._unsub = undefined;
    this._hub = undefined;
    this._ids = undefined;
    this._synced = false;
  }

  private _sync(force: boolean): void {
    const hub = this._hub;
    if (!hub) {
      return;
    }
    const ids = this._resolveIds(this._host);
    if (!force && this._synced && sameIds(this._ids, ids)) {
      return;
    }
    this._unsub?.();
    this._ids = ids;
    this._synced = true;
    this._unsub = ids?.length
      ? hub.subscribeEntities(ids, () => this._assign())
      : undefined;
    this._assign();
  }

  private _assign(): void {
    const host = this._host as unknown as Record<PropertyKey, unknown>;
    const previous = host[this._propertyKey] as V | undefined;
    const next = this._select(this._hub!, this._ids, previous);
    if (next === previous) {
      return;
    }
    host[this._propertyKey] = next;
  }
}

const sameIds = (
  a: readonly string[] | undefined,
  b: readonly string[] | undefined
) =>
  a === b ||
  (!!a && !!b && a.length === b.length && a.every((id, i) => id === b[i]));

const addHubController =
  <V>(
    resolveIds: (host: unknown) => readonly string[] | undefined,
    select: (
      hub: EntityStatesHub,
      ids: readonly string[] | undefined,
      previous: V | undefined
    ) => V | undefined
  ) =>
  (proto: object, propertyKey: string): void => {
    (proto.constructor as typeof ReactiveElement).addInitializer((host) => {
      new EntityStatesHubController<V>(host, propertyKey, resolveIds, select);
    });
  };

/**
 * Consumes `entityStatesHubContext` and narrows it to the `HassEntityState`
 * for the entity ID found at `entityIdPath` on the host (e.g.
 * `["_config", "entity"]`). Only changes to that entity update the host.
 */
export const consumeEntityState = (config: ConsumeEntryConfig) =>
  addHubController<HassEntityState>(
    (host) => {
      const id = resolveAtPath(host, config.entityIdPath);
      return typeof id === "string" ? [id] : [];
    },
    (hub, ids) => (ids?.length ? hub.get(ids[0]) : undefined)
  );

/**
 * Like {@link consumeEntityState} but for one or more entity IDs at
 * `entityIdPath` (a string or string array; wrapped with {@link ensureArray}).
 * Resolves to a record keyed by entity ID containing the currently-available
 * entities (missing entities and non-string IDs are filtered out). Returns the
 * previous record when none of the selected entities changed.
 */
export const consumeEntityStates = (config: ConsumeEntryConfig) =>
  addHubController<Record<string, HassEntityState>>(
    (host) => {
      const ids = ensureArray(resolveAtPath(host, config.entityIdPath));
      return Array.isArray(ids)
        ? ids.filter((id): id is string => typeof id === "string")
        : undefined;
    },
    (hub, ids, previous) => {
      if (!ids || !hub.ready) {
        return undefined;
      }
      const result: Record<string, HassEntityState> = {};
      for (const id of ids) {
        const stateObj = hub.get(id);
        if (stateObj !== undefined) result[id] = stateObj;
      }
      return preserveUnchangedEntityStatesRecord(previous, result);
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
export const consumeStates =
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
