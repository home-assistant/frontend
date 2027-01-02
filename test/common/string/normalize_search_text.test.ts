import { describe, expect, it } from "vitest";

import { normalizeSearchText } from "../../../src/common/string/normalize-search-text";

describe("normalizeSearchText", () => {
  it("strips diacritics", () => {
    expect(normalizeSearchText("Büro")).toBe("Buro");
  });

  it("replaces curly single quotes with straight quotes", () => {
    expect(normalizeSearchText("Let’s Encrypt")).toBe("Let's Encrypt");
    expect(normalizeSearchText("‘quoted’")).toBe("'quoted'");
  });

  it("replaces curly double quotes with straight quotes", () => {
    expect(normalizeSearchText("“quoted”")).toBe('"quoted"');
  });

  it("leaves straight quotes unchanged", () => {
    expect(normalizeSearchText(`it's "fine"`)).toBe(`it's "fine"`);
  });
});
