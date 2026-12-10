import { afterEach, describe, expect, it } from "vitest";
import "../src/components/info-button/global";
import type { HacInfoButton } from "../src/components/info-button/hac-info-button";

const mount = async (html: string) => {
  document.body.innerHTML = html;
  const infoButton = document.querySelector("hac-info-button") as HacInfoButton;
  await infoButton.updateComplete;
  const button = infoButton.shadowRoot!.querySelector("button")!;
  const popover = infoButton.shadowRoot!.querySelector("hac-popover")!;
  await popover.updateComplete;
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      // eslint-disable-next-line no-await-in-loop
      await infoButton.updateComplete;
      // eslint-disable-next-line no-await-in-loop
      await popover.updateComplete;
    }
  };
  return { infoButton, button, popover, settle };
};

afterEach(() => {
  document.body.innerHTML = "";
});

// The popover opens and closes itself too, so `open` and the button's state
// must follow it, or the parent and screen readers see the wrong state.
describe("hac-info-button", () => {
  it("names the button and keeps open in sync with the popover", async () => {
    const { infoButton, button, popover, settle } = await mount(
      `<hac-info-button accessible-label="About logging in">Help</hac-info-button>`
    );
    expect(button.getAttribute("aria-label")).toBe("About logging in");
    expect(button.getAttribute("aria-expanded")).toBe("false");

    button.click();
    await settle();
    expect(infoButton.open).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("true");

    button.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        composed: true,
      })
    );
    await settle();
    expect(popover.open).toBe(false);
    expect(infoButton.open).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("false");

    infoButton.show();
    await settle();
    expect(popover.open).toBe(true);
  });

  it("follows the popover when it refuses to open or close", async () => {
    const { infoButton, popover, settle } = await mount(
      `<hac-info-button accessible-label="About logging in">Help</hac-info-button>`
    );
    const cancel = (ev: Event) => ev.preventDefault();

    infoButton.addEventListener("hac-popover-show", cancel, { once: true });
    infoButton.show();
    await settle();
    expect(popover.open).toBe(false);
    expect(infoButton.open).toBe(false);

    infoButton.show();
    await settle();
    expect(popover.open).toBe(true);

    infoButton.addEventListener("hac-popover-hide", cancel, { once: true });
    infoButton.hide();
    await settle();
    expect(popover.open).toBe(true);
    expect(infoButton.open).toBe(true);
  });

  it("keeps a request made while the popover closes", async () => {
    const { infoButton, popover, settle } = await mount(
      `<hac-info-button accessible-label="About logging in">Help</hac-info-button>`
    );
    infoButton.show();
    await settle();

    infoButton.addEventListener("hac-popover-hide", () => infoButton.show(), {
      once: true,
    });
    infoButton.hide();
    await settle();
    expect(infoButton.open).toBe(true);
    expect(popover.open).toBe(true);
  });

  it("keeps a request made while the popover closes itself", async () => {
    const { infoButton, button, popover, settle } = await mount(
      `<hac-info-button accessible-label="About logging in">Help</hac-info-button>`
    );
    infoButton.show();
    await settle();

    infoButton.addEventListener("hac-popover-hide", () => infoButton.show(), {
      once: true,
    });
    button.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        composed: true,
      })
    );
    await settle();
    expect(infoButton.open).toBe(true);
    expect(popover.open).toBe(true);
  });

  it("closes when it is moved", async () => {
    const { infoButton, popover, settle } = await mount(
      `<hac-info-button accessible-label="About logging in">Help</hac-info-button>`
    );
    infoButton.show();
    await settle();

    infoButton.remove();
    document.body.append(infoButton);
    await settle();
    expect(popover.open).toBe(false);
    expect(infoButton.open).toBe(false);

    infoButton.show();
    await settle();
    expect(popover.open).toBe(true);
  });

  it("follows the popover when another update is pending", async () => {
    const { infoButton, button, popover, settle } = await mount(
      `<hac-info-button accessible-label="About logging in">Help</hac-info-button>`
    );
    infoButton.show();
    await settle();

    infoButton.addEventListener(
      "hac-popover-hide",
      () => {
        infoButton.accessibleLabel = "About signing in";
      },
      { once: true }
    );
    button.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        composed: true,
      })
    );
    await settle();
    expect(popover.open).toBe(false);
    expect(infoButton.open).toBe(false);

    infoButton.show();
    await settle();
    expect(popover.open).toBe(true);
  });

  // The content is slotted through the info button, so it is focused in the
  // tree around it, not in the popover's own tree
  it("returns focus to the button on Escape from a link in the content", async () => {
    const { infoButton, button, settle } = await mount(
      `<hac-info-button accessible-label="About logging in"
        >Help <a href="#">Learn more</a></hac-info-button
      >`
    );
    infoButton.show();
    await settle();

    const link = infoButton.querySelector("a")!;
    link.focus();
    link.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        composed: true,
      })
    );
    await settle();
    expect(infoButton.open).toBe(false);
    expect(infoButton.shadowRoot!.activeElement).toBe(button);
  });
});
