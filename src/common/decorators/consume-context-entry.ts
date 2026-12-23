import type { Context } from "@lit/context";
import type {
  EntityStatesChange,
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
} from "../../data/context";
import type { EntityStatesHub } from "../../state/entity-states-hub";
import type { EntityRegistryDisplayEntry } from "../../data/entity/entity_registry";
import type { LocalizeFunc } from "../translations/localize";
import { ensureArray } from "../array/ensure-array";
import { consume, ContextSubscriptionController } from "./consume";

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

interface FieldTypeError<T> {
  message: "The field type does not accept the value";
  value: T;
}

// Decorators can only reject a field through their return type, like
// `@consume` from @lit/context does. Private fields cannot be checked.
type FieldMustAccept<
  Proto,
  Key extends PropertyKey,
  T,
> = Key extends keyof Proto
  ? [T | undefined] extends [Proto[Key]]
    ? undefined
    : FieldTypeError<T>
  : undefined;

type EntityStatesDecorator<T> = <Proto extends object, Key extends string>(
  proto: Proto,
  propertyKey: Key
) => FieldMustAccept<Proto, Key, T>;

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
      hub: EntityStatesHub | undefined,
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
        this._sync(true);
      },
      true
    );
    _host.addController(this);
  }

  // Runs after the hub context request, so this only syncs without a hub
  public hostConnected(): void {
    if (!this._hub) {
      this._sync(false);
    }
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
    // Keep the last value while disconnected, the hub comes back on connect
    if (!this._hub && !this._host.isConnected) {
      return;
    }
    const ids = this._resolveIds(this._host);
    if (!force && this._synced && sameItems(this._ids, ids)) {
      return;
    }
    this._unsub?.();
    this._ids = ids;
    this._synced = true;
    this._unsub =
      this._hub && ids?.length
        ? this._hub.subscribeEntities(ids, () => this._assign())
        : undefined;
    this._assign();
  }

  private _assign(): void {
    const host = this._host as unknown as Record<PropertyKey, unknown>;
    const previous = host[this._propertyKey] as V | undefined;
    this._setValue(this._select(this._hub, this._ids, previous));
  }

  private _setValue(next: V | undefined): void {
    const host = this._host as unknown as Record<PropertyKey, unknown>;
    const previous = host[this._propertyKey] as V | undefined;
    if (next === previous) {
      return;
    }
    host[this._propertyKey] = next;
    this._host.requestUpdate(this._propertyKey, previous);
  }
}

const sameItems = (
  a: readonly unknown[] | undefined,
  b: readonly unknown[] | undefined
) =>
  a === b ||
  (!!a && !!b && a.length === b.length && a.every((item, i) => item === b[i]));

const addHubController = <V>(
  resolveIds: (host: unknown) => readonly string[] | undefined,
  select: (
    hub: EntityStatesHub | undefined,
    ids: readonly string[] | undefined,
    previous: V | undefined
  ) => V | undefined
): EntityStatesDecorator<V> =>
  ((proto: object, propertyKey: string): void => {
    (proto.constructor as typeof ReactiveElement).addInitializer((host) => {
      new EntityStatesHubController<V>(host, propertyKey, resolveIds, select);
    });
  }) as EntityStatesDecorator<V>;

/**
 * Consumes `entityStatesHubContext` and narrows it to the `HassEntityState`
 * for the entity ID found at `entityIdPath` on the host (e.g.
 * `["_config", "entity"]`). Only changes to that entity update the host.
 *
 * The field is `undefined` while the entity does not exist or there is no
 * entity ID, and `null` while the states have not loaded yet. Its type must
 * accept `null`.
 */
export const consumeEntityState = (config: ConsumeEntryConfig) =>
  addHubController<HassEntityState | null>(
    (host) => {
      const id = resolveAtPath(host, config.entityIdPath);
      return typeof id === "string" ? [id] : [];
    },
    (hub, ids) => {
      if (!ids?.length) {
        return undefined;
      }
      return hub?.ready ? hub.get(ids[0]) : null;
    }
  );

/**
 * Like {@link consumeEntityState} but for one or more entity IDs at
 * `entityIdPath` (a string or string array; wrapped with {@link ensureArray}).
 * Resolves to a record keyed by entity ID containing the currently-available
 * entities (missing entities and non-string IDs are filtered out). Returns the
 * previous record when none of the selected entities changed.
 *
 * The field is `undefined` while the path holds no ID or ID list, `{}` for an
 * empty list, and `null` while the states of a non-empty list have not
 * loaded yet. Its type must accept `null`.
 */
export const consumeEntityStates = (config: ConsumeEntryConfig) =>
  addHubController<Record<string, HassEntityState> | null>(
    (host) => {
      const ids = ensureArray(resolveAtPath(host, config.entityIdPath));
      return Array.isArray(ids)
        ? ids.filter((id): id is string => typeof id === "string")
        : undefined;
    },
    (hub, ids, previous) => {
      if (!ids) {
        return undefined;
      }
      if (ids.length > 0 && !hub?.ready) {
        return null;
      }
      const result: Record<string, HassEntityState> = {};
      for (const id of ids) {
        const stateObj = hub?.get(id);
        if (stateObj) {
          result[id] = stateObj;
        }
      }
      return preserveUnchangedEntityStatesRecord(previous ?? undefined, result);
    }
  );

interface ConsumeStatesConfig<Host> {
  filter: (entityId: string, stateObj: HassEntityState, host: Host) => boolean;
  when?: (host: Host) => boolean;
  watch?: readonly PropertyKey[];
}

class FilteredEntityStatesController<Host> implements ReactiveController {
  private _hub?: EntityStatesHub;

  private _watched?: unknown[];

  private _unsub?: UnsubscribeFunc;

  constructor(
    private readonly _host: ReactiveElement,
    private readonly _propertyKey: PropertyKey,
    private readonly _config: ConsumeStatesConfig<Host>
  ) {
    new ContextSubscriptionController(
      _host,
      entityStatesHubContext,
      (hub) => {
        if (hub === this._hub) {
          return;
        }
        this._unsubscribe();
        this._hub = hub;
        this._sync();
      },
      true
    );
    _host.addController(this);
  }

  public hostUpdate(): void {
    if (!sameItems(this._watched, this._watchedValues())) {
      this._sync();
    }
  }

  public hostDisconnected(): void {
    this._unsubscribe();
    this._hub = undefined;
    this._watched = undefined;
  }

  private get _record(): Record<PropertyKey, unknown> {
    return this._host as unknown as Record<PropertyKey, unknown>;
  }

  private _watchedValues(): unknown[] {
    return (this._config.watch ?? []).map((key) => this._record[key]);
  }

  private _unsubscribe(): void {
    this._unsub?.();
    this._unsub = undefined;
  }

  private _sync(): void {
    this._watched = this._watchedValues();
    const hub = this._hub;
    if (!hub || (this._config.when && !this._config.when(this._host as Host))) {
      this._unsubscribe();
      return;
    }
    this._unsub ??= hub.subscribe((_states, change) => this._onChange(change));
    this._scan();
  }

  private _scan(): void {
    const next: HassEntityStates = {};
    for (const [entityId, stateObj] of this._hub!.states) {
      if (this._config.filter(entityId, stateObj, this._host as Host)) {
        next[entityId] = stateObj;
      }
    }
    this._setValue(preserveUnchangedEntityStatesRecord(this._value, next));
  }

  private _onChange(change: EntityStatesChange): void {
    if (change.replace) {
      this._scan();
      return;
    }
    const previous = this._value;
    let next: HassEntityStates | undefined;
    for (const entityId of change.changed.keys()) {
      const stateObj = this._hub!.states.get(entityId);
      const value =
        stateObj && this._config.filter(entityId, stateObj, this._host as Host)
          ? stateObj
          : undefined;
      if (previous[entityId] === value) {
        continue;
      }
      next ??= { ...previous };
      if (value) {
        next[entityId] = value;
      } else {
        delete next[entityId];
      }
    }
    if (next) {
      this._setValue(next);
    }
  }

  private get _value(): HassEntityStates {
    return (this._record[this._propertyKey] as HassEntityStates) ?? {};
  }

  private _setValue(next: HassEntityStates): void {
    const previous = this._record[this._propertyKey];
    if (next === previous) {
      return;
    }
    this._record[this._propertyKey] = next;
    this._host.requestUpdate(this._propertyKey, previous);
  }
}

/**
 * Consumes `entityStatesHubContext` and narrows it to the entities matching
 * `filter`. Returns the previous record when no matching entity was added,
 * removed or changed, so the host only rerenders for matching entities.
 * State changes only run `filter` for the changed entities.
 *
 * While `when` returns false, the hub is not subscribed and the previous
 * record is kept. List the host properties that `filter` or `when` read in
 * `watch` to re-run against the latest states when they change.
 */
export const consumeStates =
  <Host = unknown>(config: ConsumeStatesConfig<Host>) =>
  (proto: object, propertyKey: string): void => {
    (proto.constructor as typeof ReactiveElement).addInitializer((host) => {
      new FilteredEntityStatesController<Host>(host, propertyKey, config);
    });
  };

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
