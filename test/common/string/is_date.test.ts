import { expect, test } from "vitest";
import { isDate, isDateOrDateTime } from "../../../src/common/string/is_date";

test("isDate", () => {
  expect(isDate("ABC")).toBe(false);

  expect(isDate("2021-02-03", false)).toBe(true);
  expect(isDate("2021-02-03", true)).toBe(true);

  expect(isDate("2021-05-25T19:23:52+00:00", true)).toBe(true);
  expect(isDate("2021-05-25T19:23:52+00:00", false)).toBe(false);
});

test("isDateOrDateTime takes a date or a date and time", () => {
  for (const input of [
    "2026-12-20",
    "2026-12-20T15:00",
    "2026-12-20T15:00:30",
    "2026-12-20T15:00:00+01:00",
    "2026-12-20T15:00:00Z",
  ]) {
    expect(isDateOrDateTime(input)).toBe(true);
  }
});

test("isDateOrDateTime rejects anything else", () => {
  for (const input of [
    "tomorrow",
    "2026-12-20 15:00",
    "2026-13-01",
    "2026-02-30",
    "2026-12-20T25:00",
    "1797778800",
  ]) {
    expect(isDateOrDateTime(input)).toBe(false);
  }
});
