import type { LocalizeFunc } from "../../common/translations/localize";

/**
 * The screen reader message for a list search: how many items match, or that
 * nothing does. A live region is only read out when its text changes, so the
 * message names the search.
 *
 * Returns undefined when there is no search.
 * @param search - The search text
 * @param items - The list rows, with section titles as strings
 * @param isResult - Whether a row is a result, so placeholder rows and rows
 * offered for any search, like "Add custom item", are not counted
 * @param localize - The localize function
 * @param notFoundLabel - The not found label; one that takes the search is
 * used when nothing matches, as it names the search already
 */
export const searchResultsStatus = <T>(
  search: string,
  items: readonly (T | string)[],
  isResult: (item: T) => boolean,
  localize?: LocalizeFunc,
  notFoundLabel?: string | ((search: string) => string)
): string | undefined => {
  if (!search) {
    return undefined;
  }
  const count = items.filter(
    (item): item is T => typeof item !== "string" && isResult(item)
  ).length;
  const term = `‘${search}’`;
  if (!count) {
    return typeof notFoundLabel === "function"
      ? notFoundLabel(search)
      : localize?.("ui.components.combo-box.no_results", { term });
  }
  return localize?.("ui.components.combo-box.result_count", { count, term });
};

/**
 * The screen reader message for the active row of a list whose focus stays in
 * a search field: the row's text and its place among the rows that can be
 * picked.
 *
 * Returns undefined when the active row can't be picked.
 * @param items - The list rows, with section titles as strings
 * @param index - The index of the active row
 * @param isOption - Whether a row can be picked, so placeholder and disabled
 * rows are skipped and not counted
 * @param selectedId - The id of the selected item
 * @param localize - The localize function
 * @param getOptionAnnouncementDetail - Additional text shown in a custom row
 */
export const activeOptionStatus = <
  T extends { id: string; primary: string; secondary?: string },
>(
  items: readonly (T | string)[],
  index: number,
  isOption: (item: T) => boolean,
  selectedId?: string,
  localize?: LocalizeFunc,
  getOptionAnnouncementDetail?: (item: T) => string | undefined
): string | undefined => {
  const options = items.filter(
    (item): item is T => typeof item !== "string" && isOption(item)
  );
  const item = items[index];
  if (typeof item === "string" || !item || !options.includes(item)) {
    return undefined;
  }
  const option = [
    item.primary,
    item.secondary,
    getOptionAnnouncementDetail?.(item),
  ]
    .filter(Boolean)
    .join(", ");
  const position = options.indexOf(item) + 1;
  const count = options.length;
  const selected = item.id === selectedId;
  return (
    localize?.(
      selected
        ? "ui.components.combo-box.selected_option"
        : "ui.components.combo-box.active_option",
      { option, index: position, count }
    ) || `${option}${selected ? ", selected" : ""}, ${position} of ${count}`
  );
};
