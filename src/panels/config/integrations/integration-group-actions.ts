import { html, nothing } from "lit";
import type {
  DataTableGroupActions,
  DataTableRowData,
} from "../../../components/data-table/ha-data-table";
import "./ha-integration-group-actions";

// A menu to open the integration on the integration group headers of a table
// grouped by its integration column. The groups are named after the
// integrations' titles, so the domain comes from the rows in each group. Groups
// with rows of no integration or of several get no menu.
export const integrationGroupActions = <T extends DataTableRowData>(
  grouping: string | undefined,
  column: string,
  rows: T[],
  rowDomains: (row: T) => string[]
): DataTableGroupActions | undefined => {
  if (grouping !== column) {
    return undefined;
  }
  const groupDomains = new Map<string, Set<string>>();
  for (const row of rows) {
    const group = row[column];
    if (typeof group !== "string") {
      continue;
    }
    let domains = groupDomains.get(group);
    if (!domains) {
      domains = new Set();
      groupDomains.set(group, domains);
    }
    for (const domain of rowDomains(row)) {
      domains.add(domain);
    }
  }
  return (group) => {
    const domains = groupDomains.get(group);
    return domains?.size === 1
      ? html`<ha-integration-group-actions
          .domain=${[...domains][0]}
          .name=${group}
        ></ha-integration-group-actions>`
      : nothing;
  };
};
