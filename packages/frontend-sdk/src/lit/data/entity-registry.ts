import { ENTITY_REGISTRY } from "../../data/entity-registry/source";
import type {
  EntityRegistryChange,
  EntityRegistryDisplayEntry,
  EntityRegistryEntries,
} from "../../types";
import {
  consumeAll,
  consumeEntries,
  consumeEntry,
  consumeFiltered,
} from "./collection";
import type { ConsumeDecorator } from "./consume";

/**
 * Keeps the field set to the entity registry entry of the entity whose ID is
 * at `entityIdPath` on the host, like `["_config", "entity"]`. The field is
 * `undefined` while the entity has no entry, which does not mean it has no
 * state, and `null` while the registry has not loaded yet. Add `@state()` to
 * update the host when the entry changes.
 *
 * `entityIdPath` works like in `consumeEntityState`.
 *
 * @example
 * @state()
 * @consumeEntityRegistryEntry({ entityIdPath: ["_config", "entity"] })
 * private _entry?: EntityRegistryDisplayEntry | null;
 */
export const consumeEntityRegistryEntry = (config: {
  entityIdPath: readonly string[];
}): ConsumeDecorator<EntityRegistryDisplayEntry | null> =>
  consumeEntry(ENTITY_REGISTRY, config.entityIdPath);

/**
 * Like {@link consumeEntityRegistryEntry}, for one or more entity IDs at
 * `entityIdPath`. The field is a record of the entries that exist, keyed by
 * entity ID, or `null` while the registry has not loaded yet.
 */
export const consumeEntityRegistryEntries = (config: {
  entityIdPath: readonly string[];
}): ConsumeDecorator<Record<string, EntityRegistryDisplayEntry> | null> =>
  consumeEntries(ENTITY_REGISTRY, config.entityIdPath);

/**
 * Keeps the field set to all entity registry entries, or `null` while they
 * have not loaded yet, and updates the host every time any entry changes,
 * without `@state()`: the field can stay the same object when entries change.
 *
 * `shouldUpdate` gets the entries and the change: the entries that changed,
 * mapped to their previous entry, or `replace` when all entries are new.
 * Return `false` to skip an update. With `@state()` on the field, the host can
 * update anyway.
 */
export const consumeAllEntityRegistryEntries = (
  config: {
    shouldUpdate?: (
      entries: EntityRegistryEntries | null,
      change: EntityRegistryChange
    ) => boolean;
  } = {}
): ConsumeDecorator<EntityRegistryEntries | null> =>
  consumeAll(ENTITY_REGISTRY, config.shouldUpdate);

/**
 * Keeps the field set to a record of the entity registry entries that `filter`
 * matches, keyed by entity ID, or `null` while the registry has not loaded
 * yet. The record stays the same object until a matching entry is added,
 * removed or changed, so with `@state()` the host only updates for those.
 *
 * `when` and `watch` work like in `consumeFilteredEntityStates`.
 *
 * @example
 * @state()
 * @consumeFilteredEntityRegistryEntries({
 *   filter: (_entityId, entry, host: MyCard) =>
 *     entry.device_id === host._config?.device,
 *   watch: ["_config"],
 * })
 * private _entries?: Record<string, EntityRegistryDisplayEntry> | null;
 */
export const consumeFilteredEntityRegistryEntries = <Host = unknown>(config: {
  filter: (
    entityId: string,
    entry: EntityRegistryDisplayEntry,
    host: Host
  ) => boolean;
  when?: (host: Host) => boolean;
  watch?: readonly PropertyKey[];
}): ConsumeDecorator<Record<string, EntityRegistryDisplayEntry> | null> =>
  consumeFiltered(ENTITY_REGISTRY, config);
