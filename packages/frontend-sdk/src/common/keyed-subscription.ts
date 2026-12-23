import type { Unsubscribe } from "../types";

export interface KeyedSubscriptionOptions<K, T> {
  subscribe: (
    host: Element,
    key: K,
    callback: (value: T | undefined) => void
  ) => Unsubscribe;
  sameKey?: (a: K, b: K) => boolean;
  /** Skips a value that is the same as the last one, and keeps the last one. */
  sameValue?: (a: T, b: T) => boolean;
  /** Keeps the last value while there is no key, instead of `undefined`. */
  keepValueWithoutKey?: boolean;
}

/**
 * Keeps a subscription for the current key, like an entity ID, while it is
 * connected. A new key subscribes again, the same key does nothing.
 */
export class KeyedSubscription<K, T> {
  private _connected = false;

  private _key?: K;

  private _value?: T;

  private _unsubscribe?: Unsubscribe;

  private _generation = 0;

  public constructor(
    private readonly _host: Element,
    private readonly _options: KeyedSubscriptionOptions<K, T>,
    private readonly _callback: (value: T | undefined) => void
  ) {}

  public setKey(key: K | undefined): void {
    if (this._isSameKey(key)) {
      return;
    }
    this._key = key;
    if (this._connected) {
      this._subscribe();
    }
  }

  public connect(): void {
    if (this._connected) {
      return;
    }
    this._connected = true;
    this._subscribe();
  }

  public disconnect(): void {
    this._connected = false;
    this._generation++;
    this._unsubscribe?.();
    this._unsubscribe = undefined;
  }

  private _subscribe(): void {
    this._unsubscribe?.();
    this._unsubscribe = undefined;
    const generation = ++this._generation;
    const key = this._key;
    if (key === undefined) {
      if (this._value !== undefined && !this._options.keepValueWithoutKey) {
        this._set(undefined);
      }
      return;
    }
    const unsubscribe = this._options.subscribe(this._host, key, (value) => {
      // Values of a subscription that a newer key or a disconnect replaced
      if (generation === this._generation) {
        this._set(value);
      }
    });
    // The first value can disconnect the host or change the key before
    // subscribe returns
    if (generation === this._generation) {
      this._unsubscribe = unsubscribe;
    } else {
      unsubscribe();
    }
  }

  private _isSameKey(key: K | undefined): boolean {
    if (key === undefined || this._key === undefined) {
      return key === this._key;
    }
    return (this._options.sameKey ?? Object.is)(key, this._key);
  }

  private _set(value: T | undefined): void {
    if (
      value !== undefined &&
      this._value !== undefined &&
      this._options.sameValue?.(this._value, value)
    ) {
      return;
    }
    this._value = value;
    this._callback(value);
  }
}
