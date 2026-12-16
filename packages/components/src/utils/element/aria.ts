/**
 * Sets `aria-expanded` through the `ariaExpanded` property, so a button
 * component can pass it on to the button inside it instead of getting the
 * attribute on its host. Falls back to the attribute where browsers lack ARIA
 * reflection, before Chrome 81 and Firefox 119.
 */
export const setAriaExpanded = (
  element: HTMLElement,
  expanded: boolean | null
): void => {
  const value = expanded === null ? null : String(expanded);
  const target: object = element;
  if ("ariaExpanded" in target) {
    element.ariaExpanded = value;
  } else if (value === null) {
    element.removeAttribute("aria-expanded");
  } else {
    element.setAttribute("aria-expanded", value);
  }
};
