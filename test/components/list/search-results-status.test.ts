import { describe, expect, it } from "vitest";
import {
  activeOptionStatus,
  searchResultsStatus,
} from "../../../src/components/list/search-results-status";
import { mockLocalize } from "../../fixtures/hass";

interface Row {
  id: string;
  // Like "Add custom item" or "Add new area", offered for any search
  action?: boolean;
}

const isResult = (row: Row) => !row.action;

describe("searchResultsStatus", () => {
  it("counts only the rows that are results", () => {
    const rows: (Row | string)[] = [
      "Lights",
      { id: "kitchen_light" },
      { id: "bedroom_light" },
      { id: "add_new", action: true },
    ];
    expect(searchResultsStatus("light", rows, isResult, mockLocalize)).toBe(
      'ui.components.combo-box.result_count: {"count":2,"term":"‘light’"}'
    );
    expect(
      searchResultsStatus(
        "garage",
        ["Lights", { id: "add_new", action: true }],
        isResult,
        mockLocalize
      )
    ).toBe('ui.components.combo-box.no_results: {"term":"‘garage’"}');
  });

  it("uses a not found label that takes the search", () => {
    expect(
      searchResultsStatus(
        "garage",
        [],
        isResult,
        mockLocalize,
        (search) => `No areas found for ‘${search}’`
      )
    ).toBe("No areas found for ‘garage’");
  });

  // A live region is only read out when its text changes.
  it("names the search, so a new search with as many results is read out", () => {
    expect(
      searchResultsStatus("bedroom", [{ id: "a" }], isResult, mockLocalize)
    ).not.toBe(
      searchResultsStatus("fan", [{ id: "b" }], isResult, mockLocalize)
    );
  });

  it("is undefined without a search", () => {
    expect(
      searchResultsStatus("", [{ id: "a" }], isResult, mockLocalize)
    ).toBeUndefined();
  });
});

describe("activeOptionStatus", () => {
  interface Option {
    id: string;
    primary: string;
    secondary?: string;
    disabled?: boolean;
  }

  const rows: (Option | string)[] = [
    "Sensors",
    { id: "off", primary: "Old battery", disabled: true },
    { id: "in", primary: "Battery Input", secondary: "Inverter" },
    { id: "out", primary: "Battery Output" },
  ];
  const canPick = (row: Option) => !row.disabled;

  // The position must match what arrow keys can reach.
  it("counts only the rows that can be picked", () => {
    expect(activeOptionStatus(rows, 2, canPick, undefined, mockLocalize)).toBe(
      'ui.components.combo-box.active_option: {"option":"Battery Input, Inverter","index":1,"count":2}'
    );
  });

  it("says when the active row is the selected item", () => {
    expect(activeOptionStatus(rows, 3, canPick, "out", mockLocalize)).toBe(
      'ui.components.combo-box.selected_option: {"option":"Battery Output","index":2,"count":2}'
    );
  });

  it("includes the identifying text supplied by a custom row", () => {
    expect(
      activeOptionStatus(
        rows,
        2,
        canPick,
        undefined,
        mockLocalize,
        (row) => row.id
      )
    ).toBe(
      'ui.components.combo-box.active_option: {"option":"Battery Input, Inverter, in","index":1,"count":2}'
    );
  });

  it("uses a readable fallback when localization is unavailable or empty", () => {
    expect(activeOptionStatus(rows, 2, canPick, "in", () => "")).toBe(
      "Battery Input, Inverter, selected, 1 of 2"
    );
    expect(activeOptionStatus(rows, 3, canPick)).toBe("Battery Output, 2 of 2");
  });

  it("is undefined for section titles, disabled rows and no active row", () => {
    expect(activeOptionStatus(rows, 0, canPick, undefined, mockLocalize)).toBe(
      undefined
    );
    expect(activeOptionStatus(rows, 1, canPick, undefined, mockLocalize)).toBe(
      undefined
    );
    expect(
      activeOptionStatus(rows, -1, canPick, undefined, mockLocalize)
    ).toBeUndefined();
  });
});
