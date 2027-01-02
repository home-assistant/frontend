import { ContextProvider } from "@lit/context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../../src/panels/calendar/ha-recurrence-rule-editor";
import type { RecurrenceRuleEditor } from "../../../src/panels/calendar/ha-recurrence-rule-editor";
import {
  configContext,
  internationalizationContext,
} from "../../../src/data/context";
import { TimeZone } from "../../../src/data/translation";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../../src/types";
import { createMockHass } from "../../fixtures/hass";

// jsdom has no form-associated elements, which the real inputs need
vi.mock("../../../src/components/input/ha-input", () => ({}));
vi.mock("../../../src/components/ha-date-input", () => ({}));
vi.mock("../../../src/components/ha-select", () => ({}));

describe("ha-recurrence-rule-editor monthly repeat", () => {
  let host: HTMLElement;
  let element: RecurrenceRuleEditor;

  const select = (id: string) =>
    element.shadowRoot!.querySelector<
      HTMLElement & { value: string; options: { value: string }[] }
    >(`#${id}`)!;

  const choose = async (id: string, value: string) => {
    select(id).dispatchEvent(
      new CustomEvent("selected", { detail: { value } })
    );
    await element.updateComplete;
  };

  const setStart = async (date: string) => {
    element.dtstart = new Date(`${date}T10:00:00`);
    await element.updateComplete;
  };

  beforeEach(async () => {
    const hass = createMockHass();
    host = document.createElement("div");
    new ContextProvider(host, {
      context: internationalizationContext,
      initialValue: hass as HomeAssistantInternationalization,
    });
    new ContextProvider(host, {
      context: configContext,
      initialValue: hass as unknown as HomeAssistantConfig,
    });
    element = document.createElement("ha-recurrence-rule-editor");
    element.locale = hass.locale;
    element.timezone = "UTC";
    element.dtstart = new Date("2026-12-08T10:00:00");
    element.addEventListener("value-changed", (ev) => {
      element.value = (ev as CustomEvent<{ value: string }>).detail.value;
    });
    host.append(element);
    document.body.append(host);
    await element.updateComplete;
    await choose("freq", "monthly");
  });

  afterEach(() => {
    host.remove();
  });

  it.each([
    // Tuesday December 8 is the second Tuesday
    ["2026-12-08", "BYDAY=+2TU", "2026-12-17", "BYDAY=+3TH"],
    // The last weekday stays the last one
    ["2026-12-31", "BYDAY=-1TH", "2026-11-25", "BYDAY=-1WE"],
    ["2026-12-31", "BYDAY=-1TH", "2026-12-09", "BYDAY=+2WE"],
    // A month has no fixed fifth weekday
    ["2026-12-01", "BYDAY=+1TU", "2026-12-30", "BYDAY=-1WE"],
    ["2026-12-31", "BYMONTHDAY=-1", "2026-11-30", "BYMONTHDAY=-1"],
  ])(
    "follows the start date from %s with %s to %s with %s",
    async (from, before, to, after) => {
      await setStart(from);
      await choose("monthly", before);
      expect(element.value).toBe(`FREQ=MONTHLY;${before}`);

      await setStart(to);
      expect(element.value).toBe(`FREQ=MONTHLY;${after}`);
      expect(select("monthly").value).toBe(after);
      expect(select("monthly").options.map((item) => item.value)).toContain(
        after
      );
    }
  );

  it("falls back to the day of the month when it is not the last day", async () => {
    await setStart("2026-12-31");
    await choose("monthly", "BYMONTHDAY=-1");
    await setStart("2026-12-16");

    expect(element.value).toBe("FREQ=MONTHLY");
    expect(select("monthly").value).toBe("BYMONTHDAY=16");
  });

  it("keeps a rule that did not match the start date", async () => {
    element.value = "FREQ=MONTHLY;BYDAY=+1FR";
    await element.updateComplete;
    await setStart("2026-12-17");

    expect(element.value).toBe("FREQ=MONTHLY;BYDAY=+1FR");
  });

  // Los Angeles is 8 hours behind UTC, so its December 8 ends at 8 AM UTC
  describe("when Home Assistant is in another time zone", () => {
    beforeEach(async () => {
      element.timezone = "America/Los_Angeles";
      element.dtstart = new Date("2026-12-08T23:00:00Z");
      await element.updateComplete;
      await choose("monthly", "BYDAY=+2TU");
    });

    it("keeps the repeat when only the time changes", async () => {
      element.dtstart = new Date("2026-12-09T01:00:00Z");
      await element.updateComplete;

      expect(element.value).toBe("FREQ=MONTHLY;BYDAY=+2TU");
      expect(select("monthly").value).toBe("BYDAY=+2TU");
    });

    it("moves the repeat to the day in the time zone of Home Assistant", async () => {
      element.dtstart = new Date("2026-12-18T01:00:00Z");
      await element.updateComplete;

      expect(element.value).toBe("FREQ=MONTHLY;BYDAY=+3TH");
    });

    it("uses the day that is shown for an all-day event", async () => {
      element.locale = { ...element.locale, time_zone: TimeZone.local };
      element.allDay = true;
      element.dtstart = new Date("2026-12-17T00:00:00");
      await element.updateComplete;

      expect(element.value).toBe("FREQ=MONTHLY;BYDAY=+3TH");
    });
  });
});
