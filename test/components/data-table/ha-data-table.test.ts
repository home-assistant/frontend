import { nothing } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../../src/components/data-table/ha-data-table";
import type {
  DataTableRowData,
  HaDataTable,
} from "../../../src/components/data-table/ha-data-table";
import { sortData } from "../../../src/components/data-table/sort-filter";

vi.mock("../../../src/components/data-table/sort-filter", () => ({
  filterData: async (data: DataTableRowData[], _columns, filter: string) =>
    data.filter((row) => row.name.includes(filter)),
  sortData: vi.fn(async (data: DataTableRowData[]) => data),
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

// When sorted and filtered rows replace the ones on screen
describe("ha-data-table updates", () => {
  // Every list of rows the table has rendered, in order
  let shownRows: string[][];

  const lastShown = () => shownRows[shownRows.length - 1];

  const names = (rows: DataTableRowData[]) => rows.map((row) => row.name);

  // Lets pending updates finish without moving the clock
  const settle = () => vi.advanceTimersByTimeAsync(0);

  // A table whose first rows are on screen and that is idle since
  const mountTable = async (data: DataTableRowData[], sortColumn?: string) => {
    table = document.createElement("ha-data-table") as HaDataTable;
    table.columns = {
      name: { title: "Name", filterable: true, sortable: true },
    };
    table.data = data;
    table.sortColumn = sortColumn;
    shownRows = [];
    table.addController({
      hostUpdated: () => {
        const rows = table!["_filteredData"];
        if (rows) {
          shownRows.push(names(rows));
        }
      },
    });
    document.body.appendChild(table);
    await settle();
    return table;
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the rows of an idle table without waiting", async () => {
    const el = await mountTable(DATA);
    expect(lastShown()).toEqual(names(DATA));

    await vi.advanceTimersByTimeAsync(200);
    el.data = [DATA[0]];
    await settle();
    expect(lastShown()).toEqual(["apple"]);
  });

  it("renders a burst of changes once, with the last rows", async () => {
    const el = await mountTable(DATA);
    await vi.advanceTimersByTimeAsync(200);

    el.data = [DATA[0]];
    await vi.advanceTimersByTimeAsync(20);
    el.data = [DATA[1]];
    await vi.advanceTimersByTimeAsync(20);
    el.data = [DATA[2]];
    await settle();
    expect(lastShown()).toEqual(["apple"]);

    await vi.advanceTimersByTimeAsync(100);
    expect(lastShown()).toEqual(["cherry"]);
    expect(shownRows).not.toContainEqual(["banana"]);
  });

  it("keeps the newer rows when an older request finishes later", async () => {
    let finishSort!: () => void;
    vi.mocked(sortData).mockImplementationOnce(
      (data) =>
        new Promise((resolve) => {
          finishSort = () => resolve(data);
        })
    );
    const older = [DATA[2], DATA[0]];
    const el = await mountTable(older, "name");

    await vi.advanceTimersByTimeAsync(200);
    el.data = DATA;
    await settle();
    expect(lastShown()).toEqual(names(DATA));

    finishSort();
    await vi.advanceTimersByTimeAsync(200);
    expect(lastShown()).toEqual(names(DATA));
    expect(shownRows).not.toContainEqual(names(older));
  });

  it("shows only the last search term while typing", async () => {
    const el = await mountTable(DATA);
    await vi.advanceTimersByTimeAsync(200);

    el.filter = "a";
    await vi.advanceTimersByTimeAsync(50);
    el.filter = "an";
    await vi.advanceTimersByTimeAsync(50);
    el.filter = "ana";
    // The search waits 100 ms for the next key, the rows don't wait after it
    await vi.advanceTimersByTimeAsync(100);
    expect(lastShown()).toEqual(["banana"]);
    expect(shownRows).not.toContainEqual(["apple", "banana"]);
  });
});
