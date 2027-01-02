import type { Connection } from "home-assistant-js-websocket";
import { describe, expect, it, vi } from "vitest";
import {
  normalizeAlternateCalendarSettings,
  saveAlternateCalendarSettings,
  toggleAlternateCalendar,
} from "../../src/data/alternate-calendar-settings";

describe("normalizeAlternateCalendarSettings", () => {
  it("turns nothing on when the user never saved a choice", () => {
    expect(normalizeAlternateCalendarSettings(null)).toEqual({
      calendars: [],
      format: "numeric",
    });
  });

  it("ignores calendars that are not a list", () => {
    expect(
      normalizeAlternateCalendarSettings({ alternate_calendars: "hebrew" })
    ).toEqual({ calendars: [], format: "numeric" });
  });

  it("keeps only offered calendars, once each, in menu order", () => {
    expect(
      normalizeAlternateCalendarSettings({
        alternate_calendars: [
          "hebrew",
          "klingon",
          "islamic-umalqura",
          "hebrew",
          5,
        ],
        alternate_date_format: "fancy",
      })
    ).toEqual({ calendars: ["islamic-umalqura", "hebrew"], format: "numeric" });
  });

  it("keeps the named format", () => {
    expect(
      normalizeAlternateCalendarSettings({ alternate_date_format: "named" })
        .format
    ).toBe("named");
  });
});

describe("toggleAlternateCalendar", () => {
  it("turns a calendar on in menu order", () => {
    expect(
      toggleAlternateCalendar(
        { calendars: ["hebrew"], format: "numeric" },
        "islamic-umalqura"
      ).calendars
    ).toEqual(["islamic-umalqura", "hebrew"]);
  });

  it("turns a calendar off", () => {
    expect(
      toggleAlternateCalendar(
        { calendars: ["hebrew"], format: "numeric" },
        "hebrew"
      ).calendars
    ).toEqual([]);
  });
});

describe("saveAlternateCalendarSettings", () => {
  it("saves the choice in the user's calendar data", async () => {
    const sendMessagePromise = vi.fn().mockResolvedValue(undefined);
    await saveAlternateCalendarSettings(
      { sendMessagePromise } as unknown as Connection,
      { calendars: ["islamic-umalqura", "hebrew"], format: "named" }
    );
    expect(sendMessagePromise).toHaveBeenCalledWith({
      type: "frontend/set_user_data",
      key: "calendar",
      value: {
        alternate_calendars: ["islamic-umalqura", "hebrew"],
        alternate_date_format: "named",
      },
    });
  });
});
