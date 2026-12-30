// Wrappers like ha-adaptive-dialog pass their content in through slots.
export const findAutofocusElement = (host: HTMLElement): HTMLElement | null => {
  const element = host.querySelector<HTMLElement>("[autofocus]");
  if (element) {
    return element;
  }
  for (const slot of host.querySelectorAll("slot")) {
    for (const assigned of slot.assignedElements({ flatten: true })) {
      if (assigned.matches("[autofocus]")) {
        return assigned as HTMLElement;
      }
      const nested = assigned.querySelector<HTMLElement>("[autofocus]");
      if (nested) {
        return nested;
      }
    }
  }
  return null;
};
