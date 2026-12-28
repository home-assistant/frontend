import type { Unsubscribe } from "../../types";

type ContextCallback<T> = (value: T, unsubscribe?: () => void) => void;

/**
 * The `context-request` event of the community context protocol, which the
 * Home Assistant frontend answers with `@lit/context` providers. Implemented
 * here so the SDK works without Lit.
 *
 * @see https://github.com/webcomponents-cg/community-protocols/blob/main/proposals/context.md
 */
class ContextRequestEvent<T> extends Event {
  public constructor(
    public readonly context: string,
    public readonly contextTarget: Element,
    public readonly callback: ContextCallback<T>,
    public readonly subscribe: boolean
  ) {
    super("context-request", { bubbles: true, composed: true });
  }
}

export type ContextQuery<T> = { found: true; value: T } | { found: false };

/**
 * Reads a context value once. Providers answer synchronously, so `found` is
 * `false` when no provider above `host` has this context, for example while
 * `host` is not connected or Home Assistant is too old.
 */
export const queryContext = <T>(
  host: Element,
  context: string
): ContextQuery<T> => {
  let result: ContextQuery<T> = { found: false };
  host.dispatchEvent(
    new ContextRequestEvent<T>(
      context,
      host,
      (value) => {
        result = { found: true, value };
      },
      false
    )
  );
  return result;
};

export const subscribeContext = <T>(
  host: Element,
  context: string,
  callback: (value: T) => void
): Unsubscribe => {
  let active = true;
  let disposer: (() => void) | undefined;

  const onValue: ContextCallback<T> = (value, unsubscribe) => {
    if (!active) {
      unsubscribe?.();
      return;
    }
    // A provider closer to the host took over the subscription
    if (disposer && disposer !== unsubscribe) {
      disposer();
    }
    disposer = unsubscribe;
    callback(value);
  };

  host.dispatchEvent(new ContextRequestEvent<T>(context, host, onValue, true));

  return () => {
    active = false;
    disposer?.();
    disposer = undefined;
  };
};
