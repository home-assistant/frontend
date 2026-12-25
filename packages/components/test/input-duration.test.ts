import { afterEach, describe, expect, it } from "vitest";
import {
  formatDuration,
  getUnitLabel,
  parseDuration,
  splitDuration,
} from "../src/components/input/duration/duration";
import "../src/components/input/duration/global";
import type { HacInputDuration } from "../src/components/input/duration/hac-input-duration";
import { mountSegmentedField } from "./segmented-field";

const mount = (markup: string) =>
  mountSegmentedField<HacInputDuration>("hac-input-duration", markup);

afterEach(() => {
  document.body.innerHTML = "";
});

describe("duration helpers", () => {
  it("reads and writes durations", () => {
    expect(parseDuration("1:30")).toBe(5400000);
    expect(parseDuration("0:90:00")).toBe(5400000);
    expect(parseDuration("-0:00:02.5")).toBe(-2500);
    expect(parseDuration("90")).toBe(90000);
    expect(Object.is(parseDuration("-0:00"), 0)).toBe(true);
    for (const value of ["", "1:", "1:30:00:00", "abc", "1:-5"]) {
      expect(parseDuration(value)).toBeUndefined();
    }
    const all = { seconds: true, milliseconds: true };
    const none = { seconds: false, milliseconds: false };
    expect(formatDuration(-93600050, all)).toBe("-26:00:00.050");
    expect(formatDuration(5400000, none)).toBe("01:30");
  });

  it("gives the largest unit all that is left", () => {
    const total = 26 * 3600000 + 90000;
    expect(splitDuration(total, ["days", "hours", "minutes"])).toEqual({
      days: 1,
      hours: 2,
      minutes: 1,
    });
    expect(splitDuration(-total, ["hours", "minutes", "seconds"])).toEqual({
      hours: 26,
      minutes: 1,
      seconds: 30,
    });
  });

  it("puts the unit where the language has it", () => {
    expect(getUnitLabel("en", "hours", 1)).toEqual({
      text: "h",
      before: false,
    });
    expect(getUnitLabel("sw", "hours", 1)).toEqual({
      text: "saa",
      before: true,
    });
  });
});

describe("hac-input-duration", () => {
  // Carrying over right away would change the hours while someone still types
  it("carries over what doesn't fit once someone leaves", async () => {
    const { field, type, texts, settle, events, active } = await mount(
      `<hac-input-duration label="Delay"></hac-input-duration><button></button>`
    );
    field.focus();
    // No limit, so only the colon moves on
    await type("120");
    expect(active()).toBe(0);
    await type(":90");
    expect(texts()).toEqual(["120", "90", ""]);
    expect(field.value).toBe("121:30:00");
    document.querySelector("button")!.focus();
    await settle();
    expect(texts()).toEqual(["121", "30", "0"]);
    expect(events.filter((event) => event.startsWith("change"))).toEqual([
      "change:121:30:00",
    ]);
  });

  it("steps over to the next unit and stops at 0", async () => {
    const { field, press, texts, segments } = await mount(
      `<hac-input-duration label="Delay" value="0:59:00" seconds="never"></hac-input-duration>`
    );
    segments()[1].focus();
    await press("ArrowUp");
    expect(texts()).toEqual(["1", "0"]);
    await press("ArrowDown");
    expect(texts()).toEqual(["0", "59"]);
    segments()[0].focus();
    await press("ArrowDown");
    expect(field.value).toBe("00:59");
  });

  it("shows the parts a value needs with auto", async () => {
    const { field, texts, settle } = await mount(
      `<hac-input-duration label="Delay" days="auto" seconds="auto" value="26:30"></hac-input-duration>`
    );
    expect(texts()).toEqual(["1", "2", "30"]);
    field.value = "-0:00:01.5";
    await settle();
    expect(texts()).toEqual(["−", "0", "0", "1", "500"]);
    expect(field.value).toBe("-00:00:01.500");
    field.value = "";
    await settle();
    expect(texts()).toEqual(["", ""]);

    // What can't show isn't in the value either
    field.seconds = "never";
    field.sign = "never";
    field.value = "-1:30:15.5";
    await settle();
    expect(field.value).toBe("01:30");
    expect(texts()).toEqual(["1", "30"]);
  });

  it("replaces all units when pasting, also the ones that go away", async () => {
    const { field, active, paste, texts, segments, events } = await mount(
      `<hac-input-duration label="Delay" days="auto" seconds="auto" value="26:30"></hac-input-duration><button></button>`
    );
    segments()[2].focus();
    await paste("01:15");
    expect(texts()).toEqual(["1", "15"]);
    expect(field.value).toBe("01:15");
    expect(active()).toBe(1);
    // The minutes keep the focus, wherever they are now
    await paste("-02:00");
    expect(texts()).toEqual(["−", "2", "0"]);
    expect(active()).toBe(2);
    document.querySelector("button")!.focus();
    expect(events.slice(-1)).toEqual(["change:-02:00"]);
  });

  // Typing takes as many digits, and a number cut to fit would be a wrong one
  it("pastes a number into one segment when it fits", async () => {
    const { field, paste, segments } = await mount(
      `<hac-input-duration label="Delay" milliseconds="always" value="01:30:00"></hac-input-duration>`
    );
    segments()[3].focus();
    await paste("500");
    expect(field.value).toBe("01:30:00.500");
    await paste("1200");
    expect(field.value).toBe("01:30:00.500");
    segments()[0].focus();
    await paste("120");
    expect(field.value).toBe("120:30:00.500");
  });

  // Without focus somewhere in the field, leaving it can't send the change
  it("keeps the focus when the focused segment goes away", async () => {
    const { paste, segments, active, events } = await mount(
      `<hac-input-duration label="Delay" days="auto" value="26:30:00"></hac-input-duration><button></button>`
    );
    segments()[0].focus();
    await paste("01:15");
    expect(active()).toBe(0);
    document.querySelector("button")!.focus();
    expect(events.slice(-1)).toEqual(["change:01:15:00"]);
  });

  // Otherwise nobody could type another negative duration
  it("keeps the parts when clearing", async () => {
    const { field, texts, settle } = await mount(
      `<hac-input-duration label="Offset" days="auto" with-clear value="-26:00:00.500"></hac-input-duration>`
    );
    field.shadowRoot!.querySelector<HTMLElement>(".clear")!.click();
    await settle();
    expect(field.value).toBe("");
    expect(texts()).toEqual(["+", "", "", "", "", ""]);
  });

  // A sign alone isn't a duration, so a required field stays empty
  it("switches the sign from any segment", async () => {
    const { field, type, press, texts, segments, settle } = await mount(
      `<hac-input-duration label="Offset" sign="always" required></hac-input-duration><button></button>`
    );
    segments()[1].focus();
    await type("-");
    expect(texts()[0]).toBe("−");
    expect(field.value).toBe("");
    expect(field.checkValidity()).toBe(false);
    await type("2");
    expect(field.value).toBe("-02:00:00");
    segments()[0].focus();
    await press("+");
    expect(field.value).toBe("02:00:00");
    expect(field.checkValidity()).toBe(true);

    // Minus nothing is just nothing
    await press("-");
    segments()[1].focus();
    await type("0");
    document.querySelector("button")!.focus();
    await settle();
    expect(texts()).toEqual(["+", "0", "0", "0"]);
  });
});
