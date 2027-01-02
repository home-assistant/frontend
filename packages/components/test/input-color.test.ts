import { afterEach, describe, expect, it } from "vitest";
import "../src/components/input/color/global";
import {
  type HacInputColor,
  parseHexColor,
} from "../src/components/input/color/hac-input-color";

const mount = async (html: string) => {
  document.body.innerHTML = html;
  const field = document.querySelector("hac-input-color") as HacInputColor;
  // Validity is read after a render and can cause one more
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      // eslint-disable-next-line no-await-in-loop
      await field.updateComplete;
    }
  };
  await settle();
  const root = field.shadowRoot!;
  const events: string[] = [];
  field.addEventListener("input", () => events.push(`input ${field.value}`));
  field.addEventListener("change", () => events.push(`change ${field.value}`));
  return {
    field,
    root,
    input: () => root.querySelector<HTMLInputElement>("input.control")!,
    events,
    settle,
  };
};

const type = (input: HTMLInputElement, text: string) => {
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
};

const leave = (input: HTMLInputElement) => {
  input.dispatchEvent(new Event("change"));
  input.dispatchEvent(new Event("blur"));
};

const paste = (input: HTMLInputElement, text: string) => {
  const ev = new Event("paste", {
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  Object.defineProperty(ev, "clipboardData", {
    value: { getData: () => text },
  });
  input.dispatchEvent(ev);
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("hac-input-color", () => {
  it("reads hex colors in all their forms", () => {
    expect(parseHexColor("#03A9F4")).toBe("#03a9f4");
    expect(parseHexColor(" 03a9f4 ")).toBe("#03a9f4");
    expect(parseHexColor("f0a")).toBe("#ff00aa");
    expect(parseHexColor("#f0a8")).toBe("#ff00aa");
    expect(parseHexColor("#03a9f480")).toBe("#03a9f4");
    expect(parseHexColor("#03a9f")).toBeUndefined();
    expect(parseHexColor("red")).toBeUndefined();
    expect(parseHexColor("")).toBeUndefined();
  });

  // The value is always a color or empty: half typed text stays out of it
  // until it is one, and capitals and short forms are tidied up on commit
  it("keeps typed text apart from the value until it is a color", async () => {
    const { field, input, events, settle } = await mount(
      `<hac-input-color label="Color" value="#03a9f4"></hac-input-color>`
    );

    type(input(), "12A");
    await settle();
    expect(field.value).toBe("#03a9f4");

    type(input(), "12A456");
    await settle();
    expect(field.value).toBe("#12a456");
    expect(input().value).toBe("12A456");

    leave(input());
    await settle();
    expect(input().value).toBe("12a456");

    events.length = 0;
    type(input(), "f0a");
    leave(input());
    await settle();
    expect(field.value).toBe("#ff00aa");
    expect(input().value).toBe("ff00aa");
    expect(events).toEqual([
      "input #12a456",
      "input #ff00aa",
      "change #ff00aa",
    ]);

    type(input(), "f0a9f");
    leave(input());
    await settle();
    expect(field.value).toBe("#ff00aa");
    expect(field.checkValidity()).toBe(false);

    expect(events.filter((ev) => ev.startsWith("change"))).toEqual([
      "change #ff00aa",
    ]);
  });

  // Like in most forms: the parent writes the value back on every input
  it("keeps the typing of a parent that sets the value back", async () => {
    const { field, input, events, settle } = await mount(
      `<hac-input-color label="Color" value="#03a9f4"></hac-input-color>`
    );
    field.addEventListener("input", () => {
      const value = field.value;
      field.value = value;
    });

    type(input(), "1");
    await settle();
    expect(input().value).toBe("1");

    type(input(), "123456");
    await settle();
    leave(input());
    await settle();
    expect(field.value).toBe("#123456");
    expect(events).toContain("change #123456");
  });

  // Pasting sets the text without the browser counting it as an edit, so it
  // sends no change event of its own when the field is left
  it("takes over pasted colors and sends a change for them", async () => {
    const { field, input, events, settle } = await mount(
      `<hac-input-color label="Color" value="#03a9f4"></hac-input-color>`
    );

    paste(input(), " #FF9800AA ");
    await settle();
    expect(field.value).toBe("#ff9800");
    expect(input().value).toBe("ff9800");

    input().dispatchEvent(new Event("blur"));
    await settle();
    expect(events).toEqual(["input #ff9800", "change #ff9800"]);

    type(input(), "ab");
    input().setSelectionRange(2, 2);
    paste(input(), "#12zz3456789");
    await settle();
    expect(input().value).toBe("ab1234");
    expect(field.value).toBe("#ab1234");
  });

  // Without the hex, or with it locked, the field still has to stop a form
  // without a color
  it("is invalid when required and empty, also without a hex to type", async () => {
    for (const attributes of ["", "hex-readonly", "hide-hex"]) {
      // eslint-disable-next-line no-await-in-loop
      const { field } = await mount(
        `<hac-input-color label="Color" required ${attributes}></hac-input-color>`
      );
      expect(field.checkValidity()).toBe(false);
      // Counts for Enter like a text field only while the hex can be typed
      expect(field.type).toBe(attributes === "hide-hex" ? "color" : "text");
      field.value = "#03a9f4";
      // eslint-disable-next-line no-await-in-loop
      await field.updateComplete;
      expect(field.checkValidity()).toBe(true);
    }
  });

  it("empties the field for values that aren't colors", async () => {
    const { field, input, events, settle } = await mount(
      `<hac-input-color label="Color" value="#ABC"></hac-input-color>`
    );
    expect(field.value).toBe("#aabbcc");

    // Before the render tidies it up, leaving without an edit is no change
    field.setAttribute("value", "#DEF");
    expect(field.value).toBe("#ddeeff");
    input().dispatchEvent(new Event("blur"));
    expect(events).toEqual([]);

    field.value = "red";
    expect(field.value).toBe("");

    field.removeAttribute("value");
    await settle();
    expect(field.value).toBe("");
  });

  // A change listener can save what it gets: a color that was only there
  // while typing, or a new default, must not decide it
  it("sends a change only for committed colors", async () => {
    const { field, input, events, settle } = await mount(
      `<hac-input-color label="Color" value="#03a9f4"></hac-input-color>`
    );

    type(input(), "123456");
    type(input(), "12345");
    expect(field.value).toBe("#03a9f4");
    field.defaultValue = "#123456";
    leave(input());
    await settle();
    expect(events.filter((ev) => ev.startsWith("change"))).toEqual([]);

    type(input(), "123456");
    leave(input());
    await settle();
    expect(events.filter((ev) => ev.startsWith("change"))).toEqual([
      "change #123456",
    ]);
  });

  it("drops typed text on a form reset", async () => {
    const { field, input, settle } = await mount(
      `<hac-input-color label="Color" value="#03a9f4"></hac-input-color>`
    );
    type(input(), "12");
    await settle();

    field.formResetCallback();
    await settle();
    expect(input().value).toBe("03a9f4");
    expect(field.checkValidity()).toBe(true);
  });
});
