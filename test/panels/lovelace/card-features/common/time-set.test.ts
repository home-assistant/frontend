import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import type { TimeWrite } from "../../../../../src/panels/lovelace/card-features/common/time-set";
import {
  confirmTimeWrites,
  parseTime,
  toZonedDate,
} from "../../../../../src/panels/lovelace/card-features/common/time-set";

const entity = (entity_id: string, state: string): HassEntityState => ({
  entity_id,
  state,
  attributes: {},
  last_changed: "",
  last_updated: "",
  context: { id: "", parent_id: null, user_id: null },
});

const write = (id: number, entityId: string, key: string): TimeWrite => ({
  id,
  entityId,
  key,
});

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

describe("parseTime", () => {
  it("reads a time entity", () => {
    expect(parseTime(entity("time.alarm", "07:05:30"))).toEqual({
      hours: 7,
      minutes: 5,
      seconds: 30,
    });
  });

  it("reads an input_datetime with a date", () => {
    expect(
      parseTime(entity("input_datetime.wake", "2026-12-03 23:09:00"))
    ).toEqual({ hours: 23, minutes: 9, seconds: 0 });
  });

  it("reads a time without seconds", () => {
    expect(parseTime(entity("input_datetime.wake", "7:05"))).toEqual({
      hours: 7,
      minutes: 5,
      seconds: 0,
    });
  });

  it("reads a datetime in the given time zone", () => {
    expect(
      parseTime(
        entity("datetime.next_run", "2026-12-03T15:45:10+00:00"),
        "Europe/Berlin"
      )
    ).toEqual({ hours: 16, minutes: 45, seconds: 10 });
  });

  it("has no time for unknown, unavailable or unreadable states", () => {
    expect(parseTime(entity("time.alarm", "unknown"))).toBeUndefined();
    expect(parseTime(entity("time.alarm", "unavailable"))).toBeUndefined();
    expect(parseTime(entity("time.alarm", "soon"))).toBeUndefined();
    expect(parseTime(entity("datetime.next_run", "soon"))).toBeUndefined();
  });
});

describe("confirmTimeWrites", () => {
  it("confirms the matching write and those before it", () => {
    const writes = [
      write(0, "time.a", "11:0"),
      write(1, "time.a", "11:30"),
      write(2, "time.a", "12:0"),
    ];

    expect(confirmTimeWrites(writes, "time.a", "11:30")).toEqual([
      write(2, "time.a", "12:0"),
    ]);
  });

  it("confirms only the oldest write when a time was sent twice", () => {
    const writes = [
      write(0, "time.a", "11:0"),
      write(1, "time.a", "11:30"),
      write(2, "time.a", "11:0"),
    ];

    expect(confirmTimeWrites(writes, "time.a", "11:0")).toEqual([
      write(1, "time.a", "11:30"),
      write(2, "time.a", "11:0"),
    ]);
  });

  it("drops every write when the time changed elsewhere", () => {
    const writes = [write(0, "time.a", "11:0"), write(1, "time.a", "11:30")];

    expect(confirmTimeWrites(writes, "time.a", "9:15")).toEqual([]);
    expect(confirmTimeWrites(writes, "time.a", undefined)).toEqual([]);
  });

  it("drops another entity's writes after switching entity", () => {
    const writes = [write(0, "time.a", "11:0"), write(1, "time.a", "11:30")];

    // time.b reporting the same time as a write to time.a confirms nothing
    expect(confirmTimeWrites(writes, "time.b", "11:0")).toEqual([]);
  });

  it("confirms an older write left after a newer one failed", () => {
    // The newer write to 11:30 failed and was removed
    const writes = [write(0, "time.a", "11:0")];

    expect(confirmTimeWrites(writes, "time.a", "11:0")).toEqual([]);
  });
});
