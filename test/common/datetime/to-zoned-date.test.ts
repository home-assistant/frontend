import { describe, expect, it } from "vitest";
import { toZonedDate } from "../../../src/common/datetime/to-zoned-date";

describe("toZonedDate", () => {
  it("reads the time in the given time zone", () => {
    const date = toZonedDate("2026-12-03T15:45:10+00:00", "America/New_York");

    expect([date.getHours(), date.getMinutes()]).toEqual([10, 45]);
  });

  it("follows daylight saving time in the given time zone", () => {
    const date = toZonedDate("2026-07-03T15:45:10+00:00", "America/New_York");

    expect(date.getHours()).toBe(11);
  });

  it("keeps the instant when the time is changed in the time zone", () => {
    const date = toZonedDate("2026-12-03T15:45:10+00:00", "Asia/Tokyo");

    date.setHours(9, 30, 0);

    expect(new Date(date.getTime()).toISOString()).toBe(
      "2026-12-04T00:30:00.000Z"
    );
  });

  it("uses the local time zone without one", () => {
    // Tests run in UTC
    expect(toZonedDate("2026-12-03T15:45:10+00:00").getHours()).toBe(15);
  });
});
