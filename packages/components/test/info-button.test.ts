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

const pressEscape = (target: Element) =>
  target.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      composed: true,
    })
  );

afterEach(() => {
  document.body.innerHTML = "";
});

// `open` is the popover's own state, and the attribute must follow it, so
// themes and screen readers see whether it is shown.
describe("hac-info-button", () => {
  it("names the button and follows the popover", async () => {
    const { infoButton, button, popover, settle } = await mount(
      `<hac-info-button accessible-label="About logging in">Help</hac-info-button>`
    );
    expect(button.getAttribute("aria-label")).toBe("About logging in");
    expect(button.getAttribute("aria-expanded")).toBe("false");

    button.click();
    await settle();
    expect(infoButton.open).toBe(true);
    expect(infoButton.hasAttribute("open")).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("true");

    pressEscape(button);
    await settle();
    expect(infoButton.open).toBe(false);
    expect(infoButton.hasAttribute("open")).toBe(false);

    infoButton.show();
    await settle();
    expect(popover.open).toBe(true);
    expect(infoButton.hasAttribute("open")).toBe(true);
  });

  it("keeps the attribute when the popover refuses to open or close", async () => {
    const { infoButton, popover, settle } = await mount(
      `<hac-info-button accessible-label="About logging in">Help</hac-info-button>`
    );
    const cancel = (ev: Event) => ev.preventDefault();

    infoButton.addEventListener("hac-popover-show", cancel, { once: true });
    infoButton.setAttribute("open", "");
    await settle();
    expect(popover.open).toBe(false);
    expect(infoButton.hasAttribute("open")).toBe(false);

    infoButton.show();
    await settle();
    infoButton.addEventListener("hac-popover-hide", cancel, { once: true });
    infoButton.hide();
    await settle();
    expect(popover.open).toBe(true);
    expect(infoButton.hasAttribute("open")).toBe(true);
  });

  it("opens with the attribute and closes when it is moved", async () => {
    const { infoButton, popover, settle } = await mount(
      `<hac-info-button accessible-label="About logging in" open
        >Help</hac-info-button
      >`
    );
    await settle();
    expect(popover.open).toBe(true);
    expect(infoButton.hasAttribute("open")).toBe(true);

    infoButton.remove();
    document.body.append(infoButton);
    await settle();
    expect(infoButton.open).toBe(false);
    expect(infoButton.hasAttribute("open")).toBe(false);
  });

  it("applies the last request made before the first render", async () => {
    const opened = document.createElement("hac-info-button");
    opened.setAttribute("open", "");
    document.body.append(opened);
    // Moved before it rendered, so nothing was shown yet
    opened.remove();
    document.body.append(opened);

    const closed = document.createElement("hac-info-button");
    closed.setAttribute("open", "");
    closed.hide();
    document.body.append(closed);

    await opened.updateComplete;
    await closed.updateComplete;
    await opened.shadowRoot!.querySelector("hac-popover")!.updateComplete;
    await closed.shadowRoot!.querySelector("hac-popover")!.updateComplete;
    expect(opened.open).toBe(true);
    expect(opened.hasAttribute("open")).toBe(true);
    expect(closed.open).toBe(false);
    expect(closed.hasAttribute("open")).toBe(false);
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
    pressEscape(link);
    await settle();
    expect(infoButton.open).toBe(false);
    expect(infoButton.shadowRoot!.activeElement).toBe(button);
  });
});
