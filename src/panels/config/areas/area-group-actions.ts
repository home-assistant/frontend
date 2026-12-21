import { html, nothing } from "lit";
import { computeAreaName } from "../../../common/entity/compute_area_name";
import type { DataTableGroupActions } from "../../../components/data-table/ha-data-table";
import type { HomeAssistant } from "../../../types";
import "./ha-area-group-actions";

// A menu to edit or open the area on the area group headers of a table grouped
// by its area column, which names its groups after the areas. Other groupings
// can have groups with the same names.
export const areaGroupActions = (
  grouping: string | undefined,
  areas: HomeAssistant["areas"]
): DataTableGroupActions | undefined =>
  grouping === "area"
    ? (group) => {
        const area = Object.values(areas).find(
          (entry) => computeAreaName(entry) === group
        );
        return area
          ? html`<ha-area-group-actions .area=${area}></ha-area-group-actions>`
          : nothing;
      }
    : undefined;
