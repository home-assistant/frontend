/**
 * Adds an event listener and returns a function that removes it. Unlike the
 * `signal` option, this also works before Chrome 90 and Safari 15.
 */
export const listen = <K extends keyof HTMLElementEventMap>(
  target: EventTarget,
  type: K,
  listener: (ev: HTMLElementEventMap[K]) => void,
  options?: boolean | AddEventListenerOptions
): (() => void) => {
  target.addEventListener(type, listener as EventListener, options);
  return () =>
    target.removeEventListener(type, listener as EventListener, options);
};
