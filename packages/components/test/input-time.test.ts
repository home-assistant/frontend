import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/components/input/time/global";
import type { HacInputTime } from "../src/components/input/time/hac-input-time";
import {
  getTimeFormat,
  parsePastedTime,
} from "../src/components/input/time/time-format";
import { readDigits, stepNumber } from "../src/utils/field/segments";
import { mountSegmentedField } from "./segmented-field";

const mount = (markup: string) =>
  mountSegmentedField<HacInputTime>("hac-input-time", markup);

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("time segments", () => {
  // Decides when the focus moves on: too early cuts 12 down to 1, too late
  // makes people press Tab after every 7
  it("waits for a digit only while one fits", () => {
    const read = (digits: string, max?: number, typeMax?: number) => {
      const { value, done } = readDigits(digits, { max, typeMax });
      return `${value} ${done}`;
    };
    expect(read("2", 23)).toBe("2 false");
    expect(read("3", 23)).toBe("3 true");
    expect(read("0", 23)).toBe("0 false");
    expect(read("14", 23)).toBe("14 true");
    // Doesn't fit, so it starts over
    expect(read("25", 23)).toBe("5 true");
    expect(read("451", 59)).toBe("1 false");
    expect(read("14", 12, 19)).toBe("14 true");
    expect(read("120", undefined)).toBe("120 false");
  });

  it("steps from the last number to the first", () => {
    expect(stepNumber({ min: 1, max: 12 }, 12, 1)).toBe(1);
    expect(stepNumber({ min: 0, max: 59 }, 0, -1)).toBe(59);
    expect(stepNumber({ min: 0, max: 59 }, undefined, 1)).toBe(0);
    expect(stepNumber({ min: 0 }, 0, -1)).toBe(0);
  });

  it("reads the format of a language", () => {
    expect(getTimeFormat("en-US", "auto")).toMatchObject({
      hour12: true,
      dayPeriods: ["AM", "PM"],
      dayPeriodFirst: false,
    });
    expect(getTimeFormat("ko", "auto")).toMatchObject({
      hour12: true,
      dayPeriods: ["오전", "오후"],
      dayPeriodFirst: true,
    });
    expect(getTimeFormat("fi", "auto")).toMatchObject({
      hour12: false,
      separator: ".",
    });
    // A word, not a separator
    expect(getTimeFormat("fr-CA", "24").separator).toBe(":");
  });

  // 12 AM is midnight and 12 PM is noon, which is easy to get wrong
  it("reads pasted times", () => {
    const us = getTimeFormat("en-US", "12");
    const mx = getTimeFormat("es-MX", "12");
    const de = getTimeFormat("de", "24");
    const time = (hours: number, minutes: number, seconds = 0) => ({
      hours,
      minutes,
      seconds,
    });
    expect(parsePastedTime("14:30", de)).toEqual(time(14, 30));
    expect(parsePastedTime("1430", de)).toEqual(time(14, 30));
    expect(parsePastedTime("2:30:15 PM", de)).toEqual(time(14, 30, 15));
    expect(parsePastedTime("12:05 am", de)).toEqual(time(0, 5));
    expect(parsePastedTime("12:05 p.m.", mx)).toEqual({
      ...time(12, 5),
      dayPeriod: 1,
    });
    expect(parsePastedTime("22:15", us)).toEqual({
      ...time(10, 15),
      dayPeriod: 1,
    });
    // Sinhala, where only a vowel sign tells them apart
    expect(
      parsePastedTime("2:30 ප.ව.", {
        hour12: false,
        dayPeriods: ["පෙ.ව.", "ප.ව."],
      })
    ).toEqual(time(14, 30));
    // Could be both, so AM or PM stays as it is
    expect(parsePastedTime("2:30", us)).toEqual(time(2, 30));
    for (const text of ["25:00", "14:60", "14:30 o'clock", "2024-01-01", ""]) {
      expect(parsePastedTime(text, de)).toBeUndefined();
    }
  });
});

describe("hac-input-time", () => {
  it("keeps the value in 24 hours", async () => {
    const { field, texts, settle } = await mount(
      `<hac-input-time label="Start" hour-format="12" locale="en" value="0:05"></hac-input-time>`
    );
    expect(field.value).toBe("00:05");
    expect(texts()).toEqual(["12", "05", "AM"]);

    field.value = "12:00:00";
    await settle();
    expect(field.value).toBe("12:00");
    expect(texts()).toEqual(["12", "00", "PM"]);

    field.value = "25:00";
    await settle();
    expect(field.value).toBe("");
    expect(texts()).toEqual(["", "", "--"]);
  });

  it("types a time across the segments", async () => {
    const { field, active, press, type, texts, events, settle } = await mount(
      `<hac-input-time label="Start" hour-format="12" locale="en"></hac-input-time>`
    );
    field.focus();
    // The colon after a segment that moved on by itself is ignored
    await type("2:30");
    expect(active()).toBe(2);
    await press("p");
    expect(field.value).toBe("14:30");
    expect(events).toEqual(["input:14:30"]);

    // 13 to 19 turn into PM, and A works from the minutes too
    field.value = "";
    await settle();
    field.focus();
    await type("17");
    expect(texts()).toEqual(["05", "", "PM"]);
    await type("4a");
    expect(texts()).toEqual(["05", "4", "AM"]);
    // Without waiting for a second digit
    await type(":");
    expect(active()).toBe(2);
    expect(field.value).toBe("05:04");
  });

  // The value of a half filled in field is empty, which must not look like
  // someone left an optional field out
  it("asks for the rest of a time once someone leaves", async () => {
    const { field, type, error, settle, events, segments } = await mount(
      `<hac-input-time label="Start" hour-format="24" value="14:30"></hac-input-time><button></button>`
    );
    field.focus();
    segments()[1].focus();
    segments()[1].dispatchEvent(
      new KeyboardEvent("keydown", { key: "Backspace", bubbles: true })
    );
    await settle();
    expect(field.value).toBe("");
    expect(error()).toBeUndefined();
    document.querySelector("button")!.focus();
    await settle();
    expect(error()).toBe("Enter a complete time.");
    expect(field.checkValidity()).toBe(false);
    expect(events).toEqual(["input:", "change:"]);

    field.focus();
    await type("45");
    expect(field.value).toBe("14:45");
    expect(error()).toBeUndefined();
  });

  // Consumers save on change, so it must not fire for every digit
  it("fires change once, when the focus leaves the field", async () => {
    const { field, type, press, settle, events } = await mount(
      `<hac-input-time label="Start" hour-format="24" value="10:00"></hac-input-time><button></button>`
    );
    const button = document.querySelector("button")!;
    field.focus();
    await type("1545");
    await press("ArrowUp");
    expect(events.filter((event) => event.startsWith("change"))).toEqual([]);
    button.focus();
    await settle();
    expect(events.slice(-1)).toEqual(["change:15:46"]);

    events.length = 0;
    field.focus();
    button.focus();
    await settle();
    expect(events).toEqual([]);
  });

  // Parents often set the value back that they got from the input event
  it("keeps typing when a parent sets the value back", async () => {
    const { field, press, type, texts, settle } = await mount(
      `<hac-input-time label="Start" hour-format="24" value="10:20:30"></hac-input-time><button></button>`
    );
    field.addEventListener("input", () => {
      const { value } = field;
      field.value = value;
    });
    field.focus();
    await type("1");
    expect(texts()[0]).toBe("1");
    await type("2");
    expect(field.value).toBe("12:20:30");
    await type("45:00");
    // Seconds that become 0 stay while someone types
    expect(texts()).toEqual(["12", "45", "00"]);

    // Someone else can still empty a half filled in field, where the value
    // was empty before
    await press("Backspace");
    document.querySelector("button")!.focus();
    expect(field.value).toBe("");
    field.value = "";
    await settle();
    expect(texts()).toEqual(["", ""]);
  });

  // The value was empty before too, so nothing else tells them apart
  it("empties a half typed time when asked to while focused", async () => {
    const { field, press, type, texts, settle } = await mount(
      `<hac-input-time label="Start" hour-format="24" with-clear></hac-input-time>`
    );
    field.focus();
    await type("14");
    field.value = "";
    await settle();
    expect(texts()).toEqual(["", ""]);

    // Also from the clear button, when nobody took up the last input event
    field.value = "14:30";
    await settle();
    field.focus();
    await press("Backspace");
    field.shadowRoot!.querySelector<HTMLElement>(".clear")!.focus();
    field.value = "";
    await settle();
    expect(texts()).toEqual(["", ""]);
  });

  // A save on change would first save the time nobody wants anymore
  it("fires change once when clearing", async () => {
    const { field, press, settle, events } = await mount(
      `<hac-input-time label="Start" hour-format="24" value="10:00" with-clear></hac-input-time>`
    );
    field.focus();
    await press("ArrowUp");
    const clear = field.shadowRoot!.querySelector<HTMLElement>(
      '[part="clear-button"]'
    )!;
    clear.focus();
    clear.click();
    await settle();
    expect(events).toEqual(["input:11:00", "input:", "change:"]);

    // The clear button is still part of the field
    field.value = "10:00";
    await settle();
    field.focus();
    await press("ArrowUp");
    events.length = 0;
    field.shadowRoot!.querySelector<HTMLElement>(".clear")!.focus();
    expect(events).toEqual([]);
    field.blur();
    expect(events).toEqual(["change:11:00"]);
  });

  // The language can load while someone already types
  it("keeps what someone typed when the format changes", async () => {
    const { field, type, texts, settle, events } = await mount(
      `<hac-input-time label="Start" hour-format="24" value="10:00"></hac-input-time><button></button>`
    );
    field.focus();
    await type("14");
    field.hourFormat = "12";
    field.locale = "en";
    await settle();
    expect(texts()).toEqual(["02", "00", "PM"]);
    field.hourFormat = "24";
    await settle();
    expect(texts()).toEqual(["14", "00"]);
    document.querySelector("button")!.focus();
    expect(events.slice(-1)).toEqual(["change:14:00"]);
  });

  // A lone 1 would stand for 13 hours otherwise
  it("shows the hour of the value when the format changes while typing", async () => {
    const { field, type, texts, settle } = await mount(
      `<hac-input-time label="Start" hour-format="12" locale="en" value="14:30"></hac-input-time>`
    );
    field.focus();
    await type("1");
    field.hourFormat = "24";
    await settle();
    expect(field.value).toBe("13:30");
    expect(texts()).toEqual(["13", "30"]);
    // The next digit starts over, like after any finished number
    await type("0");
    await type("9");
    expect(field.value).toBe("09:30");

    // The same number in both formats can still be typed to the end
    field.focus();
    await type("1");
    field.hourFormat = "12";
    await settle();
    expect(texts()).toEqual(["1", "30", "AM"]);
    await type("4");
    expect(field.value).toBe("14:30");
  });

  // The field must never show a complete time while its value is empty
  it("keeps the value in line when the format changes half way", async () => {
    const { field, type, texts, settle, events } = await mount(
      `<hac-input-time label="Start" hour-format="12" locale="en"></hac-input-time><button></button>`
    );
    field.focus();
    await type("23");
    field.hourFormat = "24";
    await settle();
    // The minutes go on where they were
    await type("0");
    expect(texts()).toEqual(["", "30"]);
    expect(field.checkValidity()).toBe(false);

    // Also while the hour is still being typed
    field.hourFormat = "12";
    await settle();
    field.focus();
    await type("1");
    field.hourFormat = "24";
    await settle();
    expect(texts()).toEqual(["", "30"]);

    field.seconds = "always";
    await settle();
    field.focus();
    await type("14");
    expect(field.value).toBe("");
    field.seconds = "never";
    await settle();
    expect(texts()).toEqual(["14", "30"]);
    expect(field.value).toBe("14:30");
    document.querySelector("button")!.focus();
    expect(events).toEqual(["change:14:30"]);
  });

  // It would turn 2:30 PM into half past midnight
  it("doesn't take a zero alone for midnight", async () => {
    const { field, type, texts, settle } = await mount(
      `<hac-input-time label="Start" hour-format="12" locale="en" value="14:30"></hac-input-time><button></button>`
    );
    field.focus();
    await type("0");
    document.querySelector("button")!.focus();
    await settle();
    expect(texts()).toEqual(["", "30", "PM"]);
    field.focus();
    await type("00");
    expect(field.value).toBe("00:30");
  });

  it("shows seconds when asked to, or when the value has some", async () => {
    const { field, texts, settle, events } = await mount(
      `<hac-input-time label="Start" hour-format="24" value="14:30:15"></hac-input-time><button></button>`
    );
    expect(texts()).toEqual(["14", "30", "15"]);
    field.focus();
    field.seconds = "never";
    await settle();
    expect(texts()).toEqual(["14", "30"]);
    expect(field.value).toBe("14:30");
    // Nobody changed the time
    const button = document.querySelector("button")!;
    button.focus();
    expect(events).toEqual([]);

    field.value = "16:45:20";
    await settle();
    field.focus();
    field.seconds = "auto";
    await settle();
    expect(texts()).toEqual(["16", "45", "20"]);
    button.focus();
    expect(events).toEqual([]);
    field.seconds = "always";
    field.value = "09:00";
    await settle();
    expect(texts()).toEqual(["09", "00", "00"]);
    expect(field.value).toBe("09:00:00");
  });

  // The segments go away then, and the focus with them
  it("still fires change when it turns readonly while focused", async () => {
    const { field, type, settle, events } = await mount(
      `<hac-input-time label="Start" hour-format="24" value="10:00"></hac-input-time><button></button>`
    );
    field.focus();
    await type("14");
    events.length = 0;
    field.readonly = true;
    await settle();
    expect(events).toEqual([]);
    document.querySelector("button")!.focus();
    expect(events).toEqual(["change:14:00"]);
  });

  // The picker always gives a time in 24 hours, whatever the field shows
  it("takes the time from the picker of a touch device", async () => {
    vi.stubGlobal("matchMedia", () =>
      Object.assign(new EventTarget(), { matches: true })
    );
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Android");
    const { field, settle, events, error, segments, type } = await mount(
      `<hac-input-time label="Start" hour-format="12" locale="en" value="14:30" with-clear required></hac-input-time><button></button>`
    );
    const picker = () =>
      field.shadowRoot!.querySelector<HTMLInputElement>('[type="time"]');
    const pick = async (value: string) => {
      picker()!.value = value;
      picker()!.dispatchEvent(
        new Event("input", { bubbles: true, composed: true })
      );
      picker()!.dispatchEvent(new Event("change", { bubbles: true }));
      await settle();
    };
    expect(picker()!.value).toBe("14:30");
    field.focus();
    await pick("02:30");
    await pick("");
    document.querySelector("button")!.focus();
    expect(events).toEqual([
      "input:02:30",
      "change:02:30",
      "input:",
      "change:",
    ]);

    // Without the focus, there is no leaving that shows the error
    field.formResetCallback();
    await settle();
    expect(error()).toBeUndefined();
    field.shadowRoot!.querySelector<HTMLElement>(".clear")!.click();
    await settle();
    expect(error()).toBe("Enter a time.");

    // Not every picker has seconds, so they would get lost
    field.value = "14:30:15";
    await settle();
    segments()[2].focus();
    await type("20");
    expect(field.value).toBe("14:30:20");
  });

  it("goes back to the value attribute on a reset", async () => {
    const { field, texts, type, settle } = await mount(
      `<hac-input-time label="Start" hour-format="24" value="14:30"></hac-input-time>`
    );
    field.focus();
    await type("0815");
    expect(field.value).toBe("08:15");
    field.formResetCallback();
    await settle();
    expect(field.value).toBe("14:30");
    expect(texts()).toEqual(["14", "30"]);
  });

  // Outside of inputs, the app takes single letters for its own shortcuts
  it("keeps A and P from the shortcuts of the app", async () => {
    const { field, segments, press } = await mount(
      `<hac-input-time label="Start" hour-format="12" locale="en" value="09:00"></hac-input-time>`
    );
    const keys: string[] = [];
    field.shadowRoot!.addEventListener("keydown", (ev) =>
      keys.push((ev as KeyboardEvent).key)
    );
    segments()[2].focus();
    await press("p");
    await press("x");
    expect(field.value).toBe("21:00");
    expect(keys).toEqual(["x"]);
  });
});
