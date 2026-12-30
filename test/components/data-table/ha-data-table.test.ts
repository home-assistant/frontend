import { nothing } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../../src/components/data-table/ha-data-table";
import type {
  DataTableRowData,
  HaDataTable,
} from "../../../src/components/data-table/ha-data-table";
import {
  filterData,
  sortData,
} from "../../../src/components/data-table/sort-filter";

vi.mock("../../../src/components/data-table/sort-filter", () => ({
  filterData: vi.fn(
    async (data: DataTableRowData[], _columns, filter: string) =>
      data.filter((row) => row.name.includes(filter))
  ),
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
    let previous: DataTableRowData[] | undefined;
    table.addController({
      hostUpdated: () => {
        const rows = table!["_filteredData"];
        if (rows && rows !== previous) {
          previous = rows;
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

    await vi.advanceTimersByTimeAsync(300);
    el.data = [DATA[0]];
    await settle();
    expect(lastShown()).toEqual(["apple"]);
  });

  it("renders a burst of changes once, with the last rows", async () => {
    const el = await mountTable(DATA);
    await vi.advanceTimersByTimeAsync(300);

    el.data = [DATA[0]];
    await vi.advanceTimersByTimeAsync(20);
    el.data = [DATA[1]];
    await vi.advanceTimersByTimeAsync(20);
    el.data = [DATA[2]];
    await settle();
    expect(lastShown()).toEqual(["apple"]);

    await vi.advanceTimersByTimeAsync(210);
    expect(lastShown()).toEqual(["cherry"]);
    expect(shownRows).not.toContainEqual(["banana"]);
  });

  it("sorts and renders a steady stream of changes every 100 ms", async () => {
    const el = await mountTable(DATA, "name");
    await vi.advanceTimersByTimeAsync(300);
    vi.mocked(sortData).mockClear();
    const before = shownRows.length;

    let last: DataTableRowData[] = [];
    for (let i = 0; i < 50; i++) {
      last = [{ id: String(i), name: `item ${i}` }];
      el.data = last;
      // eslint-disable-next-line no-await-in-loop
      await vi.advanceTimersByTimeAsync(20);
    }

    expect(shownRows.length - before).toBe(11);
    expect(sortData).toHaveBeenCalledTimes(11);
    expect(lastShown()).toEqual(names(last));
  });

  it("keeps sorting every 100 ms when sorts outlast the changes", async () => {
    const el = await mountTable(DATA, "name");
    await vi.advanceTimersByTimeAsync(300);
    vi.mocked(sortData)
      .mockClear()
      .mockImplementation(
        (data) =>
          new Promise((resolve) => {
            setTimeout(() => resolve(data), 50);
          })
      );
    try {
      let last: DataTableRowData[] = [];
      for (let i = 0; i < 50; i++) {
        last = [{ id: String(i), name: `item ${i}` }];
        el.data = last;
        // eslint-disable-next-line no-await-in-loop
        await vi.advanceTimersByTimeAsync(20);
      }
      await vi.advanceTimersByTimeAsync(500);

      expect(sortData).toHaveBeenCalledTimes(11);
      expect(lastShown()).toEqual(names(last));
    } finally {
      vi.mocked(sortData).mockImplementation(async (data) => data);
    }
  });

  it("shows a slow sort's rows, then sorts the latest ones", async () => {
    const el = await mountTable(DATA, "name");
    await vi.advanceTimersByTimeAsync(300);
    let finishSort!: () => void;
    vi.mocked(sortData)
      .mockClear()
      .mockImplementationOnce(
        (data) =>
          new Promise((resolve) => {
            finishSort = () => resolve(data);
          })
      );

    el.data = [DATA[0]];
    await vi.advanceTimersByTimeAsync(300);
    el.data = [DATA[1]];
    await vi.advanceTimersByTimeAsync(300);
    el.data = [DATA[2]];
    await vi.advanceTimersByTimeAsync(300);
    expect(lastShown()).toEqual(names(DATA));
    expect(sortData).toHaveBeenCalledTimes(1);

    finishSort();
    await settle();
    expect(shownRows.slice(-2)).toEqual([["apple"], ["cherry"]]);
    expect(sortData).toHaveBeenCalledTimes(2);
  });

  it("sorts the latest rows once when a slow sort ends", async () => {
    const el = await mountTable(DATA, "name");
    await vi.advanceTimersByTimeAsync(300);
    vi.mocked(sortData)
      .mockClear()
      .mockImplementation(
        (data) =>
          new Promise((resolve) => {
            setTimeout(() => resolve(data), 500);
          })
      );
    try {
      el.data = [DATA[0]];
      await vi.advanceTimersByTimeAsync(450);
      el.data = [DATA[1]];
      await vi.advanceTimersByTimeAsync(25);
      // Leaves the throttle's trailing call queued while the first sort ends
      el.data = [DATA[2]];
      await vi.advanceTimersByTimeAsync(1500);

      expect(
        vi.mocked(sortData).mock.calls.map(([rows]) => names(rows))
      ).toEqual([["apple"], ["cherry"]]);
      expect(lastShown()).toEqual(["cherry"]);
    } finally {
      vi.mocked(sortData).mockImplementation(async (data) => data);
    }
  });

  it("still sorts a newer request when the running sort fails", async () => {
    const el = await mountTable(DATA, "name");
    await vi.advanceTimersByTimeAsync(300);
    let failSort!: () => void;
    vi.mocked(sortData)
      .mockClear()
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            failSort = () => reject(new Error("worker failed"));
          })
      );
    const rejections: unknown[] = [];
    const onRejection = (reason: unknown) => rejections.push(reason);
    process.on("unhandledRejection", onRejection);
    try {
      el.data = [DATA[0]];
      await settle();
      el.sortDirection = "desc";
      await settle();
      failSort();
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(0);

      expect(rejections).toHaveLength(1);
      expect(sortData).toHaveBeenCalledTimes(2);
      expect(lastShown()).toEqual(["apple"]);
    } finally {
      process.off("unhandledRejection", onRejection);
    }
  });

  it("sorts at once when the sort column changes during a stream", async () => {
    const el = await mountTable(DATA);
    await vi.advanceTimersByTimeAsync(300);
    el.data = [DATA[1]];
    await settle();
    el.data = [DATA[2], DATA[0]];
    await settle();
    expect(lastShown()).toEqual(["banana"]);

    el.sortColumn = "name";
    await settle();
    expect(lastShown()).toEqual(["cherry", "apple"]);
    expect(sortData).toHaveBeenCalled();
  });

  it.each([
    { step: "filter", mock: filterData, sorts: 1 },
    { step: "sort", mock: sortData, sorts: 2 },
  ])(
    "never shows the old search when it changes during a slow $step",
    async ({ mock, sorts }) => {
      const el = await mountTable(DATA, "name");
      await vi.advanceTimersByTimeAsync(300);
      vi.mocked(sortData).mockClear();
      let finish!: () => void;
      vi.mocked(mock).mockImplementationOnce(
        () =>
          new Promise<DataTableRowData[]>((resolve) => {
            finish = () => resolve([DATA[0]]);
          })
      );

      el.filter = "app";
      await vi.advanceTimersByTimeAsync(150);
      el.filter = "che";
      await vi.advanceTimersByTimeAsync(150);
      finish();
      await settle();

      expect(lastShown()).toEqual(["cherry"]);
      expect(shownRows).not.toContainEqual(["apple"]);
      expect(sortData).toHaveBeenCalledTimes(sorts);
    }
  );

  it.each([
    { change: "sorting", data: DATA, sorts: 1 },
    { change: "sorting and data", data: [DATA[2]], sorts: 2 },
  ])(
    "sorts $sorts time(s) when $change changes during a slow filter",
    async ({ data, sorts }) => {
      const el = await mountTable(DATA, "name");
      await vi.advanceTimersByTimeAsync(300);
      vi.mocked(sortData).mockClear();
      let finish!: () => void;
      vi.mocked(filterData).mockImplementationOnce(
        (rows) =>
          new Promise<DataTableRowData[]>((resolve) => {
            finish = () => resolve(rows);
          })
      );

      el.filter = "e";
      await vi.advanceTimersByTimeAsync(150);
      el.sortDirection = "desc";
      el.data = data;
      await settle();
      finish();
      await vi.advanceTimersByTimeAsync(300);

      expect(sortData).toHaveBeenCalledTimes(sorts);
      expect(vi.mocked(sortData).mock.lastCall![2]).toBe("desc");
      expect(lastShown()).toEqual(names(data));
    }
  );

  it("filters again for the same search after a failed filter", async () => {
    const el = await mountTable(DATA);
    await vi.advanceTimersByTimeAsync(300);
    vi.mocked(filterData).mockRejectedValueOnce(new Error("worker failed"));
    const rejections: unknown[] = [];
    const onRejection = (reason: unknown) => rejections.push(reason);
    process.on("unhandledRejection", onRejection);
    try {
      el.filter = "che";
      await vi.advanceTimersByTimeAsync(150);
      await settle();
      expect(rejections).toHaveLength(1);

      el.sortColumn = "name";
      await settle();
      expect(lastShown()).toEqual(["cherry"]);
    } finally {
      process.off("unhandledRejection", onRejection);
    }
  });

  it("shows only the last search term while typing", async () => {
    const el = await mountTable(DATA);
    await vi.advanceTimersByTimeAsync(300);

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
