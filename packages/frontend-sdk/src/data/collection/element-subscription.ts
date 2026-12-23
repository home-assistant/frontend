import {
  KeyedSubscription,
  type KeyedSubscriptionOptions,
} from "../../common/keyed-subscription";

/** Base of the subscriptions that follow an element's lifecycle. */
export abstract class ElementSubscription<K, T> {
  private readonly _subscription: KeyedSubscription<K, T>;

  protected constructor(
    host: Element,
    options: KeyedSubscriptionOptions<K, T>,
    callback: (value: T | undefined) => void
  ) {
    this._subscription = new KeyedSubscription(host, options, callback);
  }

  protected setKey(key: K | undefined): void {
    this._subscription.setKey(key);
  }

  public connect(): void {
    this._subscription.connect();
  }

  public disconnect(): void {
    this._subscription.disconnect();
  }
}
