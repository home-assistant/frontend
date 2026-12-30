import { nothing, render, type TemplateResult } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../../src/components/data-table/ha-data-table";
import type {
  DataTableRowData,
  HaDataTable,
} from "../../../src/components/data-table/ha-data-table";

vi.mock("../../../src/components/data-table/sort-filter", () => ({
  filterData: async (data: DataTableRowData[], _columns, filter: string) =>
    data.filter((row) => row.name.includes(filter)),
  sortData: async (data: DataTableRowData[]) => data,
}));

vi.mock("../../../src/resources/virtualizer", () => ({
  loadVirtualizer: async () => undefined,
}));

// Form-associated elements and animations need features jsdom lacks
vi.mock("../../../src/components/input/ha-input-search", () => ({}));
vi.mock("../../../src/components/animation/ha-fade-in", () => ({}));

class MockResizeObserver {
  observe = vi.fn();

  unobserve = vi.fn();

  disconnect = vi.fn();
}

const DATA = [
  { id: "1", name: "apple" },
  { id: "2", name: "banana" },
  { id: "3", name: "cherry" },
];

let table: HaDataTable | undefined;

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", MockResizeObserver);

  // jsdom has no Web Animations, which rows fade in with after a skeleton
  Element.prototype.animate = vi.fn();
});

afterEach(() => {
  table?.remove();
  table = undefined;
  vi.unstubAllGlobals();
});

describe("ha-data-table search", () => {
  // Every list of rows the table has rendered, in order
  let shownRows: string[][];

  const lastShown = () => shownRows[shownRows.length - 1];

  const mountTable = (filter: string) => {
    table = document.createElement("ha-data-table") as HaDataTable;
    table.columns = { name: { title: "Name", filterable: true } };
    table.data = DATA;
    table.filter = filter;
    shownRows = [];
    table.addController({
      hostUpdated: () => {
        const rows = table!["_filteredData"];
        if (rows) {
          shownRows.push(rows.map((row) => row.name));
        }
      },
    });
    document.body.appendChild(table);
    return table;
  };

  it("never shows unfiltered rows when created with a search", async () => {
    mountTable("ban");
    await vi.waitFor(() => expect(lastShown()).toEqual(["banana"]));
    expect(shownRows).not.toContainEqual(["apple", "banana", "cherry"]);
  });

  it("still filters when the search changes later", async () => {
    const el = mountTable("");
    await vi.waitFor(() => expect(lastShown()).toHaveLength(3));
    el.filter = "che";
    await vi.waitFor(() => expect(lastShown()).toEqual(["cherry"]));
  });
});

describe("ha-data-table group actions", () => {
  const GROUPED = [
    { id: "1", name: "apple pie", group: "Pies" },
    { id: "2", name: "apple tart", group: "Tarts" },
    { id: "3", name: "cherry pie", group: "Pies" },
  ];

  const mountGrouped = (options: {
    filter?: string;
    initialCollapsedGroups?: string[];
  }) => {
    const calls: Record<string, string[]> = {};
    table = document.createElement("ha-data-table") as HaDataTable;
    table.columns = {
      name: { title: "Name", filterable: true },
      group: { title: "Group" },
    };
    table.data = GROUPED;
    table.groupColumn = "group";
    table.filter = options.filter ?? "";
    table.initialCollapsedGroups = options.initialCollapsedGroups;
    table.renderGroupActions = (group, rows) => {
      calls[group] = rows.map((row) => row.name);
      return nothing;
    };
    document.body.appendChild(table);
    return calls;
  };

  it("gives each group the rows that match the search", async () => {
    const calls = mountGrouped({ filter: "apple" });
    await vi.waitFor(() =>
      expect(calls).toEqual({
        Pies: ["apple pie"],
        Tarts: ["apple tart"],
      })
    );
  });

  it("gives a collapsed group all its rows", async () => {
    const calls = mountGrouped({ initialCollapsedGroups: ["Pies"] });
    await vi.waitFor(() =>
      expect(calls.Pies).toEqual(["apple pie", "cherry pie"])
    );
  });
});

describe("ha-data-table row links", () => {
  const mountTable = async (getRowHref?: HaDataTable["getRowHref"]) => {
    table = document.createElement("ha-data-table") as HaDataTable;
    table.clickable = true;
    table.columns = { name: { title: "Name", main: true } };
    table.data = DATA;
    table.getRowHref = getRowHref;
    document.body.appendChild(table);
    await table.updateComplete;
    return table;
  };

  const renderRow = (el: HaDataTable) => {
    const container = document.createElement("div");
    render(
      el["_renderMainValue"](DATA[0].name, DATA[0]) as TemplateResult,
      container
    );
    return container.firstElementChild!;
  };

  const clickRow = (el: HaDataTable, target: string) => {
    const rowClick = vi.fn();
    el.addEventListener("row-click", rowClick);
    el["_handleRowClick"]({
      composedPath: () => [document.createElement(target)],
      currentTarget: { rowId: "1" },
    } as any);
    return rowClick;
  };

  it("renders the main value as a link to the row's URL", async () => {
    const el = await mountTable((row) => `/item/${row.id}`);
    const main = renderRow(el);
    expect(main.localName).toBe("a");
    expect(main.getAttribute("href")).toBe("/item/1");
  });

  it("keeps the button for a row without a URL", async () => {
    const el = await mountTable(() => undefined);
    expect(renderRow(el).localName).toBe("button");
  });

  it("leaves a click on the link to the browser", async () => {
    const el = await mountTable((row) => `/item/${row.id}`);
    expect(clickRow(el, "a")).not.toHaveBeenCalled();
  });

  it("still fires row-click for a click elsewhere on the row", async () => {
    const el = await mountTable((row) => `/item/${row.id}`);
    expect(clickRow(el, "div")).toHaveBeenCalledOnce();
  });
});
