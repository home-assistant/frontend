/**
 * Wraps a callback of a custom element so an error in it does not stop the
 * frontend from notifying everyone else that subscribed to the same change.
 * The error is thrown again on its own, so it still shows in the console.
 */
export const isolateCallback =
  <A extends unknown[]>(
    callback: (...args: A) => void
  ): ((...args: A) => void) =>
  (...args) => {
    try {
      callback(...args);
    } catch (error) {
      setTimeout(() => {
        throw error;
      });
    }
  };
