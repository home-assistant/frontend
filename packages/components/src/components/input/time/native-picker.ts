/**
 * Whether a native time input opens a picker on its own. On a computer, also
 * one with a touchscreen, it has fields to type in instead.
 */
export const hasTimePicker = (): boolean =>
  /android|iphone|ipad|ipod/i.test(navigator.userAgent) ||
  // An iPad calls itself a Mac
  (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
