import { afterEach, describe, expect, it, vi } from "vitest";

import "../../../src/dialogs/generic/dialog-box";
import type { DialogBoxParams } from "../../../src/dialogs/generic/show-dialog-box";

vi.hoisted(() => {
  Object.assign(globalThis, {
    __STATIC_PATH__: "/",
    __HASS_URL__: "",
    __BUILD__: "modern",
    __VERSION__: "test",
    __BACKWARDS_COMPAT__: false,
    __SUPERVISOR__: false,
    __NAMESPACE__: "frontend",
  });
});

// Only the key handling is tested, and the test DOM cannot run these
vi.mock("../../../src/components/ha-button", () => ({}));
vi.mock("../../../src/components/ha-dialog", () => ({}));
vi.mock("../../../src/components/input/ha-input", () => ({}));

// A repeat that is not prevented clicks the focused button, which would answer
// a confirmation nobody has read.
const repeatedEnterPrevented = async (params: DialogBoxParams) => {
  const element = document.createElement("dialog-box");
  document.body.appendChild(element);
  await element.showDialog(params);
  await element.updateComplete;
  const ev = new KeyboardEvent("keydown", {
    key: "Enter",
    repeat: true,
    bubbles: true,
    composed: true,
    cancelable: true,
  });
  element.shadowRoot!.querySelector("ha-button")!.dispatchEvent(ev);
  return ev.defaultPrevented;
};

describe("dialog-box key repeat", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("ignores a repeated Enter on a confirmation", async () => {
    expect(
      await repeatedEnterPrevented({ text: "x", confirmation: true })
    ).toBe(true);
  });

  it("leaves dialogs that ask nothing alone", async () => {
    expect(await repeatedEnterPrevented({ text: "x" })).toBe(false);
  });
});
