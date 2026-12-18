import { afterEach, describe, expect, it } from "vitest";
import { submitImplicitly } from "../src/utils/element/form";

// Enter in hac-input submits like in a native input, which the browser can't
// do for an input in a shadow root. These are the rules from the HTML spec.
const submit = (html: string) => {
  document.body.innerHTML = `<form>${html}</form>`;
  const form = document.querySelector("form")!;
  let submitter: HTMLElement | null | undefined;
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    submitter = ev.submitter;
  });
  submitImplicitly(form);
  return submitter;
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("submitImplicitly", () => {
  it("clicks the first submit button", () => {
    expect(
      submit(`<input><input>
        <button type="button">Cancel</button>
        <button name="action" value="save">Save</button>
        <button>Other</button>`)?.textContent
    ).toBe("Save");
  });

  it("counts image buttons, which form.elements leaves out", () => {
    expect(
      submit(`<input><input>
        <input type="image" name="save" alt="Save">
        <button>Other</button>`)?.getAttribute("name")
    ).toBe("save");
  });

  it("does nothing while the submit button is disabled", () => {
    expect(submit("<input><button disabled>Save</button>")).toBeUndefined();
  });

  it("submits a form without a button only with a single text field", () => {
    expect(submit('<input><input type="checkbox">')).toBeNull();
    expect(submit("<input><input>")).toBeUndefined();
  });
});
