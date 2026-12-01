/**
 * Like `Node.contains`, but follows slots and shadow hosts, so slotted content
 * counts as inside the element it is slotted into.
 */
export const containsComposed = (
  container: Node,
  node: Node | null
): boolean => {
  let current: Node | null = node;
  while (current) {
    if (current === container) {
      return true;
    }
    current =
      (current as Element).assignedSlot ??
      current.parentNode ??
      (current as ShadowRoot).host ??
      null;
  }
  return false;
};

/** The focused element, looking into open shadow roots. */
export const deepActiveElement = (): Element | null => {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
};
