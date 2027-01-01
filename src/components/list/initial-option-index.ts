/** Find the initial enabled option when keyboard navigation starts. */
export const initialOptionIndex = <T extends { id: string }>(
  items: readonly (T | string)[],
  isEnabledOption: (item: T) => boolean,
  selectedId: string | undefined,
  direction: "next" | "previous"
): number => {
  if (selectedId !== undefined) {
    const selectedIndex = items.findIndex(
      (item) =>
        typeof item !== "string" &&
        item.id === selectedId &&
        isEnabledOption(item)
    );
    if (selectedIndex !== -1) {
      return selectedIndex;
    }
  }

  if (direction === "next") {
    return items.findIndex(
      (item) => typeof item !== "string" && isEnabledOption(item)
    );
  }
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index];
    if (typeof item !== "string" && isEnabledOption(item)) {
      return index;
    }
  }
  return -1;
};
