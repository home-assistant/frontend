import { afterEach, describe, expect, it } from "vitest";
import "../src/components/input/credential/global";
import type { HacInputCredential } from "../src/components/input/credential/hac-input-credential";

const settle = async (fields: HacInputCredential[]) => {
  // Validity is read after a render and can cause one more
  for (let i = 0; i < 3; i++) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.all(fields.map((field) => field.updateComplete));
  }
};

const mount = async (markup: string) => {
  document.body.innerHTML = markup;
  const fields = Array.from(
    document.querySelectorAll<HacInputCredential>("hac-input-credential")
  );
  await settle(fields);
  const form = document.querySelector("form")!;
  return { form, fields, settle: () => settle(fields) };
};

const nativeInput = (field: HacInputCredential) =>
  field.querySelector<HTMLInputElement>("input")!;

const supportText = (field: HacInputCredential) =>
  field.querySelector(".support:not(.screen-reader-only)")?.textContent?.trim();

afterEach(() => {
  document.body.innerHTML = "";
});

describe("hac-input-credential", () => {
  // Without a shadow root of its own, the styles go to the document or shadow
  // root around the field, once however many fields it has
  it("adds its styles once to the tree around it", async () => {
    const { fields } = await mount(
      `<form>
        <hac-input-credential></hac-input-credential>
        <hac-input-credential></hac-input-credential>
      </form>`
    );
    expect(document.adoptedStyleSheets).toHaveLength(1);
    expect(fields[0].querySelector("style")).toBeNull();

    const host = document.createElement("div");
    const shadowRoot = host.attachShadow({ mode: "open" });
    shadowRoot.innerHTML = "<hac-input-credential></hac-input-credential>";
    document.body.append(host);
    expect(shadowRoot.adoptedStyleSheets).toEqual(document.adoptedStyleSheets);
  });

  // IDs don't cross into other fields: two fields on a page need their own,
  // or the label and hint of one would describe the other
  it("links label, hint and error within each field", async () => {
    const { fields, settle: rerender } = await mount(
      `<form>
        <hac-input-credential label="Username" hint="Your login"></hac-input-credential>
        <hac-input-credential label="Password" hint="Case-sensitive"></hac-input-credential>
      </form>`
    );
    const ids = fields.map((field) => nativeInput(field).id);
    expect(new Set(ids).size).toBe(2);
    for (const field of fields) {
      const input = nativeInput(field);
      expect(field.querySelector("label")!.htmlFor).toBe(input.id);
      const describedBy = input.getAttribute("aria-describedby")!;
      expect(field.contains(document.getElementById(describedBy))).toBe(true);
    }

    fields[1].error = "Wrong password";
    await rerender();
    const describedBy = nativeInput(fields[1]).getAttribute(
      "aria-describedby"
    )!;
    expect(document.getElementById(describedBy)!.textContent!.trim()).toBe(
      "Wrong password"
    );
  });

  // Password managers can fill in the input without an event; a submit
  // handler that reads `value` must still get it
  it("takes over a value filled in without an event", async () => {
    const { fields } = await mount(
      `<form><hac-input-credential name="password" type="password"></hac-input-credential></form>`
    );
    const field = fields[0];
    const events: string[] = [];
    field.addEventListener("input", () => events.push(field.value));
    nativeInput(field).value = "secret";
    expect(field.value).toBe("secret");
    expect(events).toEqual(["secret"]);
    expect(field.value).toBe("secret");
    expect(events).toHaveLength(1);
  });

  // A render writes the value into the input, and must not wipe a value a
  // password manager wrote without an event before anything read it
  it("keeps a value filled in without an event through a render", async () => {
    const { fields, settle: rerender } = await mount(
      `<form><hac-input-credential name="username"></hac-input-credential></form>`
    );
    const field = fields[0];
    nativeInput(field).value = "anna";
    field.label = "Username";
    await rerender();
    expect(nativeInput(field).value).toBe("anna");
    expect(field.value).toBe("anna");
  });

  // Clearing the field must win over a fill nobody read yet, also when the
  // field's own value was already empty
  it("clears a value filled in without an event", async () => {
    const { fields, settle: rerender } = await mount(
      `<form><hac-input-credential name="password" type="password"></hac-input-credential></form>`
    );
    const field = fields[0];
    nativeInput(field).value = "secret";
    field.label = "Password";
    field.value = "";
    expect(field.checkValidity()).toBe(true);
    await rerender();
    expect(nativeInput(field).value).toBe("");
  });

  // Listeners run once the input and validity show the filled value, so they
  // can read the form or check validity. Reading `value` before still gets it.
  it("announces a fill taken over by a render after rendering it", async () => {
    const {
      form,
      fields,
      settle: rerender,
    } = await mount(
      `<form><hac-input-credential name="username" required></hac-input-credential></form>`
    );
    const field = fields[0];
    const seen: [FormDataEntryValue | null, boolean][] = [];
    field.addEventListener("input", () =>
      seen.push([new FormData(form).get("user"), field.checkValidity()])
    );
    nativeInput(field).value = "anna";
    field.name = "user";
    // Read with a render pending, like a submit handler that changed something
    expect(field.value).toBe("anna");
    await rerender();
    expect(seen).toEqual([["anna", true]]);
  });

  // The native change event bubbles out of the light DOM on its own, so the
  // field must not send a second one. A fill that only sends change is
  // announced before it, with the form up to date.
  it("fires one change event per commit", async () => {
    const { form, fields } = await mount(
      `<form><hac-input-credential name="username"></hac-input-credential></form>`
    );
    const field = fields[0];
    const events: string[] = [];
    field.addEventListener("input", () => events.push("input"));
    field.addEventListener("change", () =>
      events.push(`change:${new FormData(form).get("user")}`)
    );
    const input = nativeInput(field);
    input.value = "anna";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(events).toEqual(["input", "change:null"]);

    events.length = 0;
    field.name = "user";
    input.value = "bob";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(events).toEqual(["input", "change:bob"]);
  });

  // The invalid event doesn't bubble from the native input, and the form
  // resets the input without telling the field, also when it stops the event
  it("shows errors on submit and follows a form reset", async () => {
    const {
      form,
      fields,
      settle: rerender,
    } = await mount(
      `<form><hac-input-credential name="username" required></hac-input-credential></form>`
    );
    const field = fields[0];
    const input = nativeInput(field);
    form.addEventListener("reset", (ev) => ev.stopPropagation());
    expect(form.checkValidity()).toBe(false);
    await rerender();
    expect(supportText(field)).toBeTruthy();
    expect(input.getAttribute("aria-invalid")).toBe("true");

    input.value = "anna";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await rerender();
    form.reset();
    await new Promise((resolve) => {
      setTimeout(resolve);
    });
    expect(field.value).toBe("");
    await rerender();
    // Like a fresh form: no error until the next change or submit
    expect(supportText(field)).toBeFalsy();

    // A value set right after the reset stays
    form.reset();
    field.value = "bob";
    await new Promise((resolve) => {
      setTimeout(resolve);
    });
    await rerender();
    expect(field.value).toBe("bob");
  });
});
