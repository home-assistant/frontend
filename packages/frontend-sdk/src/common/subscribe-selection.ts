import type { Unsubscribe } from "../types";

/**
 * Subscribes to the part of a value that `select` picks. `callback` runs on
 * the first value and then only when the selected value changes identity.
 */
export const subscribeSelection = <T, V>(
  subscribe: (callback: (value: T) => void) => Unsubscribe,
  select: (value: T) => V,
  callback: (value: V) => void
): Unsubscribe => {
  let initialized = false;
  let last: V;
  return subscribe((value) => {
    const next = select(value);
    if (initialized && Object.is(next, last)) {
      return;
    }
    initialized = true;
    last = next;
    callback(next);
  });
};
