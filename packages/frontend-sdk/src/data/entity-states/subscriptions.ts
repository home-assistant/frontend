import { KeyedSubscription } from "../../common/keyed-subscription";
import type { HassEntityState } from "../../types";
import {
  sameEntityIds,
  subscribeEntityStatesRecord,
} from "./entity-states-record";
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
      { subscribe: subscribeEntityStatesRecord, sameKey: sameEntityIds },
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
