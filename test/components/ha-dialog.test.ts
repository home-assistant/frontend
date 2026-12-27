import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/components/ha-bottom-sheet";
import "../../src/components/ha-dialog";

vi.mock("@home-assistant/webawesome/dist/components/dialog/dialog", () => {
  customElements.define("wa-dialog", class extends HTMLElement {});
  return {};
});

vi.mock("@home-assistant/webawesome/dist/components/drawer/drawer", () => {
  customElements.define("wa-drawer", class extends HTMLElement {});
  return {};
});

vi.mock("../../src/components/ha-dialog-header", () => {
  customElements.define("ha-dialog-header", class extends HTMLElement {});
  return {};
});

vi.mock("../../src/components/ha-icon-button", () => {
  customElements.define("ha-icon-button", class extends HTMLElement {});
  return {};
});

// Lit counts the test run as a server, so this never gets an observer
vi.mock("@lit-labs/observers/resize-controller", () => ({
  ResizeController: class {
    observe = vi.fn();

    unobserve = vi.fn();
  },
}));

let host: HTMLElement | undefined;

afterEach(() => {
  host?.remove();
  host = undefined;
});

describe.each(["ha-dialog", "ha-bottom-sheet"] as const)("%s", (tag) => {
  const showDialog = async (dialog: HTMLElementTagNameMap[typeof tag]) => {
    await dialog.updateComplete;
    dialog
      .shadowRoot!.querySelector("wa-dialog, wa-drawer")!
      .dispatchEvent(new Event("wa-show"));
  };

  it("focuses its own autofocus child", async () => {
    const dialog = document.createElement(tag);
    host = dialog;
    host.innerHTML = "<input /><input autofocus />";
    document.body.append(host);

    await showDialog(dialog);

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(host!.querySelector("[autofocus]"))
    );
  });

  it.each([
    ["slotted in by a wrapper", "<input /><input autofocus />"],
    [
      "nested in content a wrapper slots in",
      "<input /><div><input autofocus /></div>",
    ],
  ])("focuses an autofocus element %s", async (_, content) => {
    // A wrapper like ha-adaptive-dialog passes its content through a slot
    host = document.createElement("div");
    host.attachShadow({ mode: "open" }).innerHTML =
      `<${tag}><slot></slot></${tag}>`;
    host.innerHTML = content;
    document.body.append(host);

    await showDialog(host.shadowRoot!.querySelector(tag)!);

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(host!.querySelector("[autofocus]"))
    );
  });

  it("keeps focus when something inside it opens", async () => {
    const dialog = document.createElement(tag);
    host = dialog;
    host.innerHTML = "<input autofocus /><button></button>";
    document.body.append(host);
    await showDialog(dialog);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(host!.querySelector("[autofocus]"))
    );

    const button = host.querySelector("button")!;
    button.focus();
    // The show event of a dropdown bubbles up to the dialog
    button.dispatchEvent(
      new Event("wa-show", { bubbles: true, composed: true })
    );
    await dialog.updateComplete;
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });

    expect(document.activeElement).toBe(button);
  });
});
