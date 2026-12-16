import type {
  HassEntityState,
  HassEntityStateAttributeBase,
} from "home-assistant-js-websocket";
import type { EntityRegistryEntry } from "../../data/entity/entity_registry";

/** Base attributes type that all entities share */
export type EntityAttributes = HassEntityStateAttributeBase &
  Record<string, any>;

/** Input for creating a mock entity — only the essential HassEntityState fields */
export type EntityInput = Pick<
  HassEntityState,
  "entity_id" | "state" | "attributes"
> & {
  /** Area the entity is assigned to in the mocked entity registry */
  area_id?: string;
  /** Device the entity belongs to in the mocked entity registry */
  device_id?: string;
  /** Integration that provides the entity, defaults to "demo" */
  platform?: string;
  /**
   * Options of the entity in the mocked entity registry, such as timer
   * presets or favorite positions
   */
  options?: EntityRegistryEntry["options"];
  /** When the state last changed, a random recent time by default */
  last_changed?: string;
};

/**
 * The hass mock object interface, kept intentionally loose
 * to avoid a circular dependency with provide_hass.ts.
 */
export interface MockHassLike {
  mockEntities: Record<string, any>;
  updateStates(newStates: Record<string, HassEntityState>): void;
}
