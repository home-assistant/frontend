import type { Context } from "@lit/context";
import type {
  EntityStatesChange,
  HassEntityState,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { PropertyValues, ReactiveController, ReactiveElement } from "lit";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
} from "../../types";
import {
  entitiesContext,
  entityStatesHubContext,
  internationalizationContext,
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

const wrappedShouldUpdateProtos = new WeakSet<object>();
const hostHubSyncs = new WeakMap<ReactiveElement, (() => void)[]>();

const registerHostHubSync = (host: ReactiveElement, sync: () => void) => {
  let syncs = hostHubSyncs.get(host);
  if (!syncs) {
    syncs = [];
    hostHubSyncs.set(host, syncs);
  }
  syncs.push(sync);

  const proto = Object.getPrototypeOf(host) as {
    shouldUpdate: (changedProperties: PropertyValues) => boolean;
  };
  if (wrappedShouldUpdateProtos.has(proto)) {
    return;
  }
  wrappedShouldUpdateProtos.add(proto);
  const origShouldUpdate = proto.shouldUpdate;
  proto.shouldUpdate = function (
    this: ReactiveElement,
    changedProperties: PropertyValues
  ) {
    const callbacks = hostHubSyncs.get(this);
    if (callbacks) {
      for (const callback of callbacks) {
        callback();
      }
    }
    return origShouldUpdate.call(this, changedProperties);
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
        this._hub = hub;
        this._sync(true);
      },
      false
    );
    // Sync before `shouldUpdate` so a watched-path change still re-subscribes
    // when the host rejects the update without `_stateObj` in `changedProps`.
    registerHostHubSync(_host, () => this._sync(false));
    _host.addController(this);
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
 *
 * The path is resolved again on every host update and short-circuits on
 * nullish values.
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
 * Assigns the live entity states map of the nearest `EntityStatesHub` to the
 * decorated property. The map is mutated in place, so the host is updated via
 * `requestUpdate` on every change, or only when `shouldUpdate` returns true.
 */
export const consumeAllEntityStates =
  (options?: {
    shouldUpdate?: (
      states: ReadonlyMap<string, HassEntityState>,
      change: EntityStatesChange
    ) => boolean;
  }) =>
  (proto: object, propertyKey: string): void => {
    (proto.constructor as typeof ReactiveElement).addInitializer((host) => {
      const fields = host as unknown as Record<PropertyKey, unknown>;
      let unsub: UnsubscribeFunc | undefined;
      new ContextSubscriptionController(
        host,
        entityStatesHubContext,
        (hub) => {
          unsub?.();
          fields[propertyKey] = hub.states;
          if (hub.ready) {
            host.requestUpdate(propertyKey);
          }
          unsub = hub.subscribe((states, change) => {
            fields[propertyKey] = states;
            if (
              !options?.shouldUpdate ||
              options.shouldUpdate(states, change)
            ) {
              host.requestUpdate(propertyKey);
            }
          });
        },
        false
      );
      host.addController({
        hostDisconnected: () => {
          unsub?.();
          unsub = undefined;
        },
      });
    });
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
