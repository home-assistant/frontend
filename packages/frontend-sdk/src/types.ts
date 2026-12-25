import type {
  EntityStatesChange as WebSocketEntityStatesChange,
  HassEntityState,
} from "home-assistant-js-websocket";
import type { CollectionChange } from "./data/collection/change";

export type { HassEntityState };

/**
 * What changed since the last call: `changed` maps the IDs of the entities
 * that changed, were added or were removed to their previous state. `replace`
 * is `true` when all states are new, and `changed` is empty then. Other
 * elements get the same object, so do not change it.
 */
export type EntityStatesChange = Readonly<WebSocketEntityStatesChange>;

/** Stops a subscription. Calling it more than once does nothing. */
export type Unsubscribe = () => void;

/**
 * All entity states, keyed by entity ID. It can be a `Map` or another object
 * with the same API, so do not check it with `instanceof Map`. It can stay the
 * same object after an entity changes, so do not compare it to detect changes.
 */
export type EntityStates = ReadonlyMap<string, HassEntityState>;

/**
 * What the entity registry has about an entity, for showing it. An entity can
 * have a state but no entry: entities without a unique ID, like many from
 * YAML, are not in the registry. Disabled entities have no entry here.
 *
 * The frontend's type extends this one, so only add optional fields.
 */
export interface EntityRegistryDisplayEntry {
  readonly entity_id: string;
  /**
   * The name of the entity itself. Missing or empty when the entity has none,
   * like the main entity of a device. A name that a user set can still start
   * with the name of the device, mostly before Home Assistant 2026.11.
   */
  readonly name?: string;
  /** The icon set in the registry, not the icon Home Assistant shows. */
  readonly icon?: string;
  readonly device_id?: string;
  /**
   * The area of the entity itself. When it is missing, the entity is in the
   * area of its device.
   */
  readonly area_id?: string;
  /** Label IDs. */
  readonly labels: readonly string[];
  readonly hidden?: boolean;
  readonly entity_category?: "config" | "diagnostic";
  readonly translation_key?: string;
  /** The integration the entity comes from, like `hue`. */
  readonly platform?: string;
  /** How many decimals to show. Only sensors have it. */
  readonly display_precision?: number;
}

/**
 * All entries of the entity registry, keyed by entity ID. It can be a `Map` or
 * another object with the same API, so do not check it with `instanceof Map`.
 * It can stay the same object after an entry changes, so do not compare it to
 * detect changes.
 */
export type EntityRegistryEntries = ReadonlyMap<
  string,
  EntityRegistryDisplayEntry
>;

/**
 * What changed since the last call: `changed` maps the entity IDs of the
 * entries that changed, were added or were removed to their previous entry.
 * `replace` is `true` when all entries are new, and `changed` is empty then.
 * Other elements get the same object, so do not change it.
 */
export type EntityRegistryChange = CollectionChange<EntityRegistryDisplayEntry>;
