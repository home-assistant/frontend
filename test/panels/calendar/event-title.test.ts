import { describe, expect, it } from "vitest";
import { getCalendarEventTitle } from "../../../src/panels/calendar/event-title";

describe("getCalendarEventTitle", () => {
  it.each([undefined, null, "", " \t\n"])(
    "uses the fallback for a blank title (%j)",
    (title) => {
      expect(getCalendarEventTitle(title, "Localized placeholder")).toBe(
        "Localized placeholder"
      );
    }
  );

  it("preserves nonblank titles exactly", () => {
    expect(getCalendarEventTitle("  Team lunch  ", "Fallback", "Busy")).toBe(
      "  Team lunch  "
    );
  });

  it("uses a custom label only for the calendar configured with one", () => {
    expect(getCalendarEventTitle("", "Localized placeholder", " Busy ")).toBe(
      "Busy"
    );
    expect(getCalendarEventTitle("", "Localized placeholder")).toBe(
      "Localized placeholder"
    );
  });

  it.each([[0], [42], [true], [[]], [{ trim: "Busy" }]])(
    "falls back for a non-string registry label (%j)",
    (label) => {
      expect(getCalendarEventTitle("", "Localized placeholder", label)).toBe(
        "Localized placeholder"
      );
    }
  );

  it.each([null, "", " \t\n"])(
    "falls back for a cleared label (%j)",
    (label) => {
      expect(getCalendarEventTitle("", "Localized placeholder", label)).toBe(
        "Localized placeholder"
      );
    }
  );
});
