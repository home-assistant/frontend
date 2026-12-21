/**
 * Calls `cb` and reports an error it throws as an unhandled rejection, so a
 * loop over listeners keeps going.
 */
export const callSafely = (cb: () => void): void => {
  try {
    cb();
  } catch (err: unknown) {
    Promise.reject(err);
  }
};
