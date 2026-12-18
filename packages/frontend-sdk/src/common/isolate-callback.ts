/**
 * Wraps a callback of a custom element so an error in it does not stop the
 * frontend from notifying everyone else that subscribed to the same change.
 * The error is thrown again on its own, so it still shows in the console.
 */
export const isolateCallback =
  <T>(callback: (value: T) => void): ((value: T) => void) =>
  (value) => {
    try {
      callback(value);
    } catch (error) {
      setTimeout(() => {
        throw error;
      });
    }
  };
