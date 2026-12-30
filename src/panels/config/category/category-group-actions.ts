import { html, nothing } from "lit";
import type { DataTableGroupActions } from "../../../components/data-table/ha-data-table";
import type { CategoryRegistryEntry } from "../../../data/category_registry";
import "./ha-category-group-actions";

// The same edit and delete menu as the categories filter, on the category
// group headers of a table grouped by category, which names its groups after
// the categories. Other groupings can have groups with the same names.
// onDeleted lets the page take a deleted category out of its filter. items
// adds the page's own items to the menu, and onSelect gets their choices.
export const categoryGroupActions = (
  scope: string,
  categories: CategoryRegistryEntry[] | undefined,
  grouping: string | undefined,
  onDeleted: (categoryId: string) => void,
  items?: DataTableGroupActions,
  onSelect?: (ev: CustomEvent) => void
): DataTableGroupActions | undefined =>
  grouping === "category"
    ? (group, rows) => {
        const category = categories?.find((cat) => cat.name === group);
        return category
          ? html`<ha-category-group-actions
              .category=${category}
              .scope=${scope}
              .onDeleted=${onDeleted}
              @wa-select=${onSelect}
              >${items?.(group, rows)}</ha-category-group-actions
            >`
          : nothing;
      }
    : undefined;
