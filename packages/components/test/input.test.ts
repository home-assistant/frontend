import { afterEach, describe, expect, it } from "vitest";
import "../src/components/input/global";
import type { HacInput } from "../src/components/input/hac-input";

const mount = async (html: string) => {
  document.body.innerHTML = html;
  const field = document.querySelector("hac-input") as HacInput;
  // Validity is read after a render and can cause one more
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      // eslint-disable-next-line no-await-in-loop
      await field.updateComplete;
    }
  };
  await settle();
  const root = field.shadowRoot!;
  const input = root.querySelector("input")!;
  return { field, root, input, settle };
};

const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
};

const supportText = (root: ShadowRoot) =>
  root.querySelector(".support:not(.screen-reader-only)")?.textContent?.trim();

afterEach(() => {
  document.body.innerHTML = "";
});

describe("hac-input", () => {
  // Errors must not show while someone just tabs through a form, and must go
  // away as soon as the value is fixed
  it("shows a failed constraint only after a change, then live", async () => {
    const { root, input, settle } = await mount(
      `<hac-input label="Name" required hint="As on your ID"></hac-input>`
    );
    const field = root.host as HacInput;
    field.translations = { valueMissing: "Enter a name" };

    input.dispatchEvent(new Event("blur"));
    await settle();
    expect(supportText(root)).toBe("As on your ID");
    expect(input.getAttribute("aria-describedby")).toBe("hint");
    expect(input.getAttribute("aria-invalid")).toBe("false");

    type(input, "A");
    type(input, "");
    input.dispatchEvent(new Event("blur"));
    await settle();
    expect(supportText(root)).toBe("Enter a name");
    expect(input.getAttribute("aria-describedby")).toBe("error");
    expect(input.getAttribute("aria-invalid")).toBe("true");

    type(input, "Ada");
    await settle();
    expect(supportText(root)).toBe("As on your ID");
    expect(input.getAttribute("aria-invalid")).toBe("false");
  });

  // `error` is for the parent and wins; setCustomValidity() works like the
  // native method and shows like a failed constraint
  it("waits for a change after a valid reportValidity", async () => {
    const { field, root, input, settle } = await mount(
      `<hac-input label="Name" value="Ada" required></hac-input>`
    );
    expect(field.reportValidity()).toBe(true);
    type(input, "");
    await settle();
    expect(supportText(root)).toBeUndefined();
  });

  it("picks the error text in order", async () => {
    const { field, root, input, settle } = await mount(
      `<hac-input label="Name" required></hac-input>`
    );
    field.translations = { valueMissing: "Enter a name" };

    field.error = "Already taken";
    await settle();
    expect(supportText(root)).toBe("Already taken");
    expect(field.checkValidity()).toBe(false);

    field.error = "";
    await settle();
    expect(supportText(root)).toBeUndefined();

    // Rendered before the focus, so screen readers read it with the field
    expect(field.reportValidity()).toBe(false);
    expect(supportText(root)).toBe("Enter a name");
    expect(input.getAttribute("aria-describedby")).toBe("error");
    expect(root.activeElement).toBe(input);
    expect(field.validationMessage).toBe("Enter a name");

    field.setCustomValidity("Use letters only");
    await settle();
    expect(supportText(root)).toBe("Use letters only");

    field.error = "Already taken";
    await settle();
    expect(supportText(root)).toBe("Already taken");

    field.error = "";
    field.setCustomValidity("");
    field.value = "Ada";
    await settle();
    expect(supportText(root)).toBeUndefined();
    expect(field.checkValidity()).toBe(true);

    // Checks what was set right before, not what is rendered
    field.value = "";
    expect(field.checkValidity()).toBe(false);
    field.required = false;
    expect(field.checkValidity()).toBe(true);
    field.required = true;
    expect(field.checkValidity()).toBe(false);
    expect(field.validity?.valueMissing).toBe(true);

    field.setCustomValidity("Use letters only");
    expect(field.validity?.customError).toBe(true);

    // Disabled fields aren't validated, but still show the error from outside
    field.disabled = true;
    await settle();
    expect(field.checkValidity()).toBe(true);
    expect(supportText(root)).toBeUndefined();
    field.error = "Already taken";
    await settle();
    expect(supportText(root)).toBe("Already taken");
  });

  // Password managers and browser autofill can write the value without an
  // input event. A value set by code that isn't rendered yet must not be
  // taken for one.
  it("picks up autofill, but not text a new value replaces", async () => {
    const { field, input, settle } = await mount(
      `<hac-input label="Username" required></hac-input>`
    );
    field.translations = { valueMissing: "Enter a name" };
    await settle();
    const events: string[] = [];
    // Listeners already see the validity of the filled in value
    field.addEventListener("input", () =>
      events.push(`${field.value}:${field.validationMessage}`)
    );

    input.value = "ada";
    input.dispatchEvent(
      new FocusEvent("focusin", { bubbles: true, composed: true })
    );
    expect(field.value).toBe("ada");
    expect(events).toEqual(["ada:"]);

    // Values set by code and checked before they are rendered
    events.length = 0;
    field.value = "Ada";
    field.checkValidity();
    field.value = "Bob";
    field.checkValidity();
    expect(field.value).toBe("Bob");
    expect(events).toEqual([]);

    type(input, "ada l");
    field.value = "";
    input.dispatchEvent(
      new FocusEvent("focusin", { bubbles: true, composed: true })
    );
    await settle();
    expect(field.value).toBe("");
    expect(input.value).toBe("");

    // A change without an input event, like from some password managers
    field.addEventListener("change", () =>
      events.push(`change:${field.value}`)
    );
    events.length = 0;
    input.value = "grace";
    input.dispatchEvent(new Event("change"));
    expect(events).toEqual(["grace:", "change:grace"]);
  });

  // The browser drops values a type can't hold. Taking them over must not look
  // like autofill, which sends an input event.
  it("takes over a value the browser sanitized", async () => {
    const events: string[] = [];
    // Also while it focuses itself on the first render
    const listener = (ev: Event) => events.push((ev.target as HacInput).value);
    document.addEventListener("input", listener);
    const { field, input, settle } = await mount(
      `<hac-input label="Temperature" type="number" value="warm" with-clear autofocus></hac-input>`
    );
    await settle();
    document.removeEventListener("input", listener);
    field.addEventListener("input", () => events.push(field.value));
    expect(input.value).toBe("");
    expect(field.value).toBe("");
    expect(field.shadowRoot!.querySelector('[part="clear-button"]')).toBeNull();

    input.dispatchEvent(
      new FocusEvent("focusin", { bubbles: true, composed: true })
    );
    expect(events).toEqual([]);
  });

  // Without min, steps count from the initial value, like value="1" step="2"
  // allowing odd numbers
  it("steps from the initial value", async () => {
    const { field } = await mount(
      `<hac-input label="Odd" type="number" value="1" step="2"></hac-input>`
    );
    expect(field.checkValidity()).toBe(true);
    field.value = "2";
    expect(field.checkValidity()).toBe(false);

    // From a value set right before, not the rendered one
    field.value = "9";
    field.stepUp();
    expect(field.value).toBe("11");
    field.value = "9";
    field.stepDown();
    expect(field.value).toBe("7");
  });

  it("reads off and false like the native attributes", async () => {
    const { field, input, settle } = await mount(
      `<hac-input label="Code" autocorrect="off" spellcheck="false"></hac-input>`
    );
    expect(field.autocorrect).toBe(false);
    expect(field.spellcheck).toBe(false);
    expect(input.getAttribute("spellcheck")).toBe("false");

    field.setAttribute("autocorrect", "");
    field.setAttribute("spellcheck", "");
    await settle();
    expect(field.autocorrect).toBe(true);
    expect(input.getAttribute("spellcheck")).toBe("true");
  });

  it("reads the type case-insensitively", async () => {
    const { field } = await mount(
      `<hac-input label="Password" type="PASSWORD"></hac-input>`
    );
    expect(field.type).toBe("password");
    field.removeAttribute("type");
    expect(field.type).toBe("text");
  });

  it("clears the value and shows the password", async () => {
    const { field, root, input, settle } = await mount(
      `<hac-input label="Password" type="password" value="secret" with-clear password-toggle></hac-input>`
    );
    const events: string[] = [];
    for (const name of ["hac-input-clear", "input", "change"]) {
      field.addEventListener(name, () => events.push(name));
    }

    const toggle = root.querySelector<HTMLButtonElement>(
      '[part="password-toggle-button"]'
    )!;
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    toggle.click();
    await settle();
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(input.type).toBe("text");
    expect(input.getAttribute("spellcheck")).toBe("false");
    expect(input.getAttribute("autocorrect")).toBe("off");

    const clear = root.querySelector<HTMLButtonElement>(
      '[part="clear-button"]'
    )!;
    clear.click();
    await settle();
    expect(field.value).toBe("");
    expect(input.value).toBe("");
    expect(events).toEqual(["hac-input-clear", "input", "change"]);
    expect(root.querySelector('[part="clear-button"]')).toBeNull();
    expect(root.activeElement).toBe(input);

    // A form reset goes back to the value attribute
    field.formResetCallback();
    await settle();
    expect(field.value).toBe("secret");
  });
});
