import { afterEach, describe, expect, it } from "vitest";
import "../src/components/input/time/global";
import type { HacInputTime } from "../src/components/input/time/hac-input-time";
import {
  getTimeFormat,
  parsePastedTime,
} from "../src/components/input/time/time-format";
import { readDigits, stepNumber } from "../src/utils/field/segments";

const mount = async (markup: string) => {
  document.body.innerHTML = markup;
  const field = document.querySelector("hac-input-time") as HacInputTime;
  const root = field.shadowRoot!;
  // Validity is read after a render and can cause one more
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      // eslint-disable-next-line no-await-in-loop
      await field.updateComplete;
    }
  };
  await settle();
  const segments = () =>
    Array.from(root.querySelectorAll<HTMLElement>(".segment"));
  const events: string[] = [];
  for (const name of ["input", "change"]) {
    field.addEventListener(name, () => events.push(`${name}:${field.value}`));
  }
  return {
    field,
    segments,
    settle,
    events,
    texts: () =>
      segments().map((element) =>
        element instanceof HTMLInputElement
          ? element.value
          : element.textContent!.trim()
      ),
    active: () => segments().indexOf(root.activeElement as HTMLElement),
    error: () =>
      root.querySelector(".error:not(.screen-reader-only)")?.textContent.trim(),
    // Replaces the selection like a browser does for each key
    type: async (keys: string) => {
      for (const key of keys) {
        const input = root.activeElement as HTMLInputElement;
        input.setRangeText(
          key,
          input.selectionStart!,
          input.selectionEnd!,
          "end"
        );
        input.dispatchEvent(
          new InputEvent("input", { bubbles: true, composed: true })
        );
        // eslint-disable-next-line no-await-in-loop
        await settle();
      }
    },
    press: async (key: string) => {
      root.activeElement!.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
      );
      await settle();
    },
  };
};

afterEach(() => {
  document.body.innerHTML = "";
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
    expect(events.at(-1)).toBe("change:15:46");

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

  it("shows seconds when asked to, or when the value has some", async () => {
    const { field, texts, settle } = await mount(
      `<hac-input-time label="Start" hour-format="24" value="14:30:15"></hac-input-time>`
    );
    expect(texts()).toEqual(["14", "30", "15"]);
    field.seconds = "never";
    await settle();
    expect(texts()).toEqual(["14", "30"]);
    expect(field.value).toBe("14:30");
    field.seconds = "always";
    field.value = "09:00";
    await settle();
    expect(texts()).toEqual(["09", "00", "00"]);
    expect(field.value).toBe("09:00:00");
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
    const listener = (ev: KeyboardEvent) => keys.push(ev.key);
    field.shadowRoot!.addEventListener("keydown", listener as EventListener);
    segments()[2].focus();
    await press("p");
    await press("x");
    expect(field.value).toBe("21:00");
    expect(keys).toEqual(["x"]);
  });
});
