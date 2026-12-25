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
    expect(getCalendarEventTitle("  Team lunch  ", "Fallback")).toBe(
      "  Team lunch  "
    );
  });
});
