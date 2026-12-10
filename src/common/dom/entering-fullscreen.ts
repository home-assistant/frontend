/**
 * How long after the full screen button the companion apps hide the page for
 * the change, and after that how long they keep it hidden. A later hide ends
 * streams as usual.
 */
export const FULLSCREEN_ENTER_TIME = 1000;

let enterStart = 0;

let enterId = 0;

// The last entering each stream let a hidden page through for
const claimedEnters = new WeakMap<object, number>();

/**
 * Marks that the full screen button was pressed to enter full screen. The
 * companion apps hide the page for a moment then, which shouldn't end a
 * stream. Leaving full screen isn't marked, so locking the phone or leaving
 * the app right after it always ends the streams.
 */
export const startEnteringFullscreen = () => {
  enterId++;
  enterStart = Date.now();
};

/** Ends it early, like when the browser denies full screen. */
export const cancelEnteringFullscreen = () => {
  enterStart = 0;
};

export const isEnteringFullscreen = () =>
  Date.now() - enterStart < FULLSCREEN_ENTER_TIME;

/**
 * Whether the page is hidden by entering full screen, which hides it only
 * once. Any later hiding is the user leaving, so each stream gets true only
 * once per entering.
 */
export const claimFullscreenEnterHide = (stream: object): boolean => {
  if (!isEnteringFullscreen() || claimedEnters.get(stream) === enterId) {
    return false;
  }
  claimedEnters.set(stream, enterId);
  // Counts from here, so the video still plays on when the page shows again
  enterStart = Date.now();
  return true;
};
