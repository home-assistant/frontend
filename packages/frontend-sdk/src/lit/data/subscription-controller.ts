import type { ReactiveController, ReactiveControllerHost } from "lit";
import {
  KeyedSubscription,
  type KeyedSubscriptionOptions,
} from "../../common/keyed-subscription";

export type ControllerHost = ReactiveControllerHost & HTMLElement;

export interface SubscriptionOptions<K, T> extends KeyedSubscriptionOptions<
  K,
  T
> {
  /** Returns the current key, like an entity ID, or `undefined` for none. */
  key: () => K | undefined;
  assign: (value: T | undefined) => void;
}

/**
 * Follows the host's lifecycle with a `KeyedSubscription`. The key is resolved
 * again before every host update, so it can follow a property like the card
 * config. It does not update the host itself.
 */
export class SubscriptionController<K, T> implements ReactiveController {
  private readonly _subscription: KeyedSubscription<K, T>;

  public constructor(
    host: ControllerHost,
    private readonly _options: SubscriptionOptions<K, T>
  ) {
    this._subscription = new KeyedSubscription(host, _options, _options.assign);
    host.addController(this);
  }

  public hostConnected(): void {
    this._subscription.setKey(this._options.key());
    this._subscription.connect();
  }

  public hostUpdate(): void {
    this._subscription.setKey(this._options.key());
  }

  public hostDisconnected(): void {
    this._subscription.disconnect();
  }
}
