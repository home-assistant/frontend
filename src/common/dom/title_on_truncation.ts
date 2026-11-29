import type { HASSDomCurrentTargetEvent } from "./fire_event";

/**
 * Set a host element's title just-in-time on hover when the text of a
 * target element is truncated ("…"). Use as an event handler on an
 * ancestor of the hover target (cards overlay their text with a click
 * layer, so the title must sit on an ancestor to be shown), e.g.
 * `@mouseover=${titleOnTruncation(name, "#name")}`.
 * Measures the content box via Range so truncation clipped inside a
 * child's shadow root (e.g. ha-badge) is detected as well.
 */
export const titleOnTruncation =
  (text: string | undefined, targetSelector?: string) =>
  (ev: HASSDomCurrentTargetEvent<HTMLElement>): void => {
    const host = ev.currentTarget;
    const el =
      (targetSelector
        ? host.querySelector<HTMLElement>(targetSelector)
        : host) ?? host;
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(el);
    const truncated =
      el.scrollWidth > el.clientWidth + 1 ||
      range.getBoundingClientRect().width > el.clientWidth + 1;
    host.title = truncated && text ? text : "";
  };
