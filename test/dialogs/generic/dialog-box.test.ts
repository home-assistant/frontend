import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

// jsdom lacks the observers and form internals these need
vi.mock("../../../src/components/ha-button", () => ({}));
vi.mock("../../../src/components/ha-dialog", () => ({}));
vi.mock("../../../src/components/ha-textarea", () => ({}));
vi.mock("../../../src/components/input/ha-input", () => ({}));

type DialogBoxElement = HTMLElement & {
  showDialog(params: DialogBoxParams): Promise<void>;
};

// Browsers click a focused button on the keydown of Enter, also when the key
// repeats, unless the keydown is cancelled. jsdom doesn't, so check the latter.
describe("dialog-box held keys", () => {
  let dialog: DialogBoxElement;

  beforeEach(async () => {
    dialog = document.createElement("dialog-box") as DialogBoxElement;
    document.body.appendChild(dialog);
    await dialog.showDialog({ confirmation: true });
  });

  afterEach(() => dialog.remove());

  const pressConfirm = (key: string, repeat: boolean) => {
    const ev = new KeyboardEvent("keydown", {
      key,
      repeat,
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    dialog
      .shadowRoot!.querySelector("ha-button[slot='primaryAction']")!
      .dispatchEvent(ev);
    return ev;
  };

  it.each([
    ["Enter", "Enter"],
    ["Space", " "],
  ])("confirms on a new press of %s, not on a held one", (_name, key) => {
    expect(pressConfirm(key, true).defaultPrevented).toBe(true);
    expect(pressConfirm(key, false).defaultPrevented).toBe(false);
  });
});
