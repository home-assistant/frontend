import { sameItems, sameRecord } from "../../common/compare";
import { KeyedSubscription } from "../../common/keyed-subscription";
import type { HassEntityState } from "../../types";
import { subscribeEntityStatesRecord } from "./entity-states-record";
import {
  type EntityStatesFilter,
  subscribeFilteredEntityStates,
} from "./filtered-entity-states";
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
export class EntityStateSubscription {
  private readonly _subscription: KeyedSubscription<
    string,
    HassEntityState | null
  >;

  public constructor(
    host: Element,
    callback: (state: HassEntityState | null | undefined) => void
  ) {
    this._subscription = new KeyedSubscription(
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
    this._subscription.setKey(entityId);
  }

  public connect(): void {
    this._subscription.connect();
  }

  public disconnect(): void {
    this._subscription.disconnect();
  }
}

/**
 * Like {@link EntityStateSubscription}, for several entities. `callback` gets
 * a record of the entities that exist, keyed by entity ID, or `null` while
 * the states have not loaded yet.
 */
export class EntityStatesSubscription {
  private readonly _subscription: KeyedSubscription<
    readonly string[],
    Record<string, HassEntityState> | null
  >;

  public constructor(
    host: Element,
    callback: (
      states: Record<string, HassEntityState> | null | undefined
    ) => void
  ) {
    this._subscription = new KeyedSubscription(
      host,
      { subscribe: subscribeEntityStatesRecord, sameKey: sameItems },
      callback
    );
  }

  public setEntityIds(entityIds: readonly string[] | undefined): void {
    // A copy, so changing the array later is not mistaken for the same IDs
    this._subscription.setKey(entityIds && [...entityIds]);
  }

  public connect(): void {
    this._subscription.connect();
  }

  public disconnect(): void {
    this._subscription.disconnect();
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
export class FilteredEntityStatesSubscription {
  private readonly _subscription: KeyedSubscription<
    EntityStatesFilter,
    Record<string, HassEntityState> | null
  >;

  public constructor(
    host: Element,
    callback: (
      states: Record<string, HassEntityState> | null | undefined
    ) => void
  ) {
    this._subscription = new KeyedSubscription(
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
    this._subscription.setKey(filter);
  }

  public connect(): void {
    this._subscription.connect();
  }

  public disconnect(): void {
    this._subscription.disconnect();
  }
}
