import { getShadowRootHost } from "./get-shadow-root-host";

/** The element and its ancestors, crossing shadow root boundaries. */
export const composedAncestors = (element: Element | null): Element[] => {
  const ancestors: Element[] = [];
  let current = element;
  while (current) {
    ancestors.push(current);
    current = current.parentElement ?? getShadowRootHost(current);
  }
  return ancestors;
};
