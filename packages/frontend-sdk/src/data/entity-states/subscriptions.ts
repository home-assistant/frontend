import { sameItems, sameRecord } from "../../common/compare";
import type { HassEntityState } from "../../types";
import { ElementSubscription } from "../collection/element-subscription";
import { subscribeEntries } from "../collection/subscribe";
import {
  type EntityStatesFilter,
  subscribeFilteredEntityStates,
} from "./filtered-entity-states";
import { ENTITY_STATES } from "./hub";
import { subscribeEntityState } from "./index";

/**
 * Keeps a subscription to the state of one entity while your element is
 * connected. Call `connect` in `connectedCallback`, `disconnect` in
 * `disconnectedCallback`, and `setEntityId` whenever the ID can change, like
 * in `setConfig`. `callback` gets the same values as with
 * {@link subscribeEntityState}.
 *
 * @example
 * class MyCard extends HTMLElement {
 *   #entity = new EntityStateSubscription(this, (state) => this.#render(state));
 *
 *   setConfig(config) {
 *     this.#entity.setEntityId(config.entity);
 *   }
 *
 *   connectedCallback() {
 *     this.#entity.connect();
 *   }
 *
 *   disconnectedCallback() {
 *     this.#entity.disconnect();
 *   }
 * }
 */
export class EntityStateSubscription extends ElementSubscription<
  string,
  HassEntityState | null
> {
  public constructor(
    host: Element,
    callback: (state: HassEntityState | null | undefined) => void
  ) {
    super(
      host,
      {
        subscribe: (subscriptionHost, entityId, onState) =>
          subscribeEntityState(subscriptionHost, {
            entityId,
            callback: onState,
          }),
      },
      callback
    );
  }

  /** `undefined` stops the subscription, and `callback` gets `undefined`. */
  public setEntityId(entityId: string | undefined): void {
    this.setKey(entityId);
  }
}

/**
 * Like {@link EntityStateSubscription}, for several entities. `callback` gets
 * a record of the entities that exist, keyed by entity ID, or `null` while
 * the states have not loaded yet.
 */
export class EntityStatesSubscription extends ElementSubscription<
  readonly string[],
  Record<string, HassEntityState> | null
> {
  public constructor(
    host: Element,
    callback: (
      states: Record<string, HassEntityState> | null | undefined
    ) => void
  ) {
    super(
      host,
      {
        subscribe: (subscriptionHost, entityIds, onStates) =>
          subscribeEntries(
            ENTITY_STATES,
            subscriptionHost,
            entityIds,
            onStates
          ),
        sameKey: sameItems,
      },
      callback
    );
  }

  public setEntityIds(entityIds: readonly string[] | undefined): void {
    // A copy, so changing the array later is not mistaken for the same IDs
    this.setKey(entityIds && [...entityIds]);
  }
}

/**
 * Keeps a subscription to the entities a filter matches while your element is
 * connected, like {@link EntityStatesSubscription}. `callback` gets the same
 * values as with {@link subscribeFilteredEntityStates}, but not when a new
 * filter matches the same entities.
 *
 * @example
 * class MyCard extends HTMLElement {
 *   #lights = new FilteredEntityStatesSubscription(this, (lights) =>
 *     this.#render(lights)
 *   );
 *
 *   setConfig(config) {
 *     this.#lights.setFilter((entityId) =>
 *       entityId.startsWith(`${config.domain}.`)
 *     );
 *   }
 *
 *   connectedCallback() {
 *     this.#lights.connect();
 *   }
 *
 *   disconnectedCallback() {
 *     this.#lights.disconnect();
 *   }
 * }
 */
export class FilteredEntityStatesSubscription extends ElementSubscription<
  EntityStatesFilter,
  Record<string, HassEntityState> | null
> {
  public constructor(
    host: Element,
    callback: (
      states: Record<string, HassEntityState> | null | undefined
    ) => void
  ) {
    super(
      host,
      {
        subscribe: (subscriptionHost, filter, onStates) =>
          subscribeFilteredEntityStates(subscriptionHost, {
            filter,
            callback: onStates,
          }),
        sameValue: sameRecord,
      },
      callback
    );
  }

  /**
   * A new function filters all entities again, the same function does
   * nothing. `undefined` stops the subscription, and `callback` gets
   * `undefined`.
   */
  public setFilter(filter: EntityStatesFilter | undefined): void {
    this.setKey(filter);
  }
}
