import { sameItems, sameRecord } from "../../common/compare";
import { type CollectionChange, REPLACED } from "../../data/collection/change";
import type { CollectionSource, Hub } from "../../data/collection/source";
import {
  subscribeAll,
  subscribeEntries,
  subscribeEntry,
  subscribeFiltered,
} from "../../data/collection/subscribe";
import {
  type ConsumeDecorator,
  createConsumeDecorator,
  resolveAtPath,
} from "./consume";

export const consumeEntry = <T, H extends Hub<T>>(
  source: CollectionSource<T, H>,
  idPath: readonly string[]
): ConsumeDecorator<T | null> =>
  createConsumeDecorator<string, T | null>({
    key: (host) => {
      const value = resolveAtPath(host, idPath);
      return typeof value === "string" ? value : undefined;
    },
    subscribe: (host, id, callback) =>
      subscribeEntry(source, host, id, callback),
  });

export const consumeEntries = <T, H extends Hub<T>>(
  source: CollectionSource<T, H>,
  idPath: readonly string[]
): ConsumeDecorator<Record<string, T> | null> =>
  createConsumeDecorator<readonly string[], Record<string, T> | null>({
    key: (host) => {
      const value = resolveAtPath(host, idPath);
      if (value === undefined || value === null) {
        return undefined;
      }
      return (Array.isArray(value) ? value : [value]).filter(
        (id): id is string => typeof id === "string"
      );
    },
    sameKey: sameItems,
    subscribe: (host, ids, callback) =>
      subscribeEntries(source, host, ids, callback),
  });

export const consumeAll = <T, H extends Hub<T>>(
  source: CollectionSource<T, H>,
  shouldUpdate?: (
    entries: ReadonlyMap<string, T> | null,
    change: CollectionChange<T>
  ) => boolean
): ConsumeDecorator<ReadonlyMap<string, T> | null> => {
  const changes = new WeakMap<object, CollectionChange<T>>();
  return createConsumeDecorator<true, ReadonlyMap<string, T> | null>({
    key: () => true,
    subscribe: (host, _key, callback) =>
      subscribeAll(source, host, (entries, change) => {
        // Only for `afterAssign`: a change can hold on to old entries
        changes.set(host, change);
        try {
          callback(entries);
        } finally {
          changes.delete(host);
        }
      }),
    afterAssign: (host, name, entries, previousEntries) => {
      const change = changes.get(host) ?? REPLACED;
      if (shouldUpdate?.(entries ?? null, change) ?? true) {
        // Lit compares against the field, which can be the same map, already
        // `null` or a private field it cannot read
        host.requestUpdate(name, previousEntries, { hasChanged: () => true });
      }
    },
  });
};

export interface ConsumeFilteredConfig<T, Host> {
  filter: (id: string, entry: T, host: Host) => boolean;
  when?: (host: Host) => boolean;
  watch?: readonly PropertyKey[];
}

export const consumeFiltered = <T, H extends Hub<T>, Host>(
  source: CollectionSource<T, H>,
  config: ConsumeFilteredConfig<T, Host>
): ConsumeDecorator<Record<string, T> | null> =>
  createConsumeDecorator<readonly unknown[], Record<string, T> | null>({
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
      subscribeFiltered(
        source,
        host,
        (id, entry) => config.filter(id, entry, host as Host),
        callback
      ),
  });
