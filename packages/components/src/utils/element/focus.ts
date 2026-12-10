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

/**
 * The focused element, looking into open shadow roots. Pass the root an
 * element lives in to also find focus inside a closed shadow root.
 */
export const deepActiveElement = (
  root: Document | ShadowRoot = document
): Element | null => {
  let active = root.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
};

/**
 * The focused element, seen from the tree `node` lives in, else from the
 * trees around it. Content slotted in from further out is focused in an
 * outer tree, which its own shadow root reports as no focus at all.
 */
export const activeElementFrom = (node: Node): Element | null => {
  let root = node.getRootNode();
  while (root instanceof ShadowRoot) {
    const active = deepActiveElement(root);
    if (active) {
      return active;
    }
    root = root.host.getRootNode();
  }
  return deepActiveElement(document);
};
