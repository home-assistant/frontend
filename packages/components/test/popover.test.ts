import { afterEach, describe, expect, it } from "vitest";
import "../src/components/popover/global";
import type { HacPopover } from "../src/components/popover/hac-popover";

const mount = async () => {
  document.body.innerHTML = `
    <button id="anchor">More info</button>
    <hac-popover for="anchor"><a id="link" href="#">Learn more</a></hac-popover>
    <button id="outside">Next</button>
  `;
  const popover = document.querySelector("hac-popover") as HacPopover;
  await popover.updateComplete;
  const get = (id: string) => document.getElementById(id) as HTMLElement;
  return {
    popover,
    anchor: get("anchor"),
    link: get("link"),
    outside: get("outside"),
  };
};

const pressEscape = () =>
  window.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
  );

afterEach(() => {
  document.body.innerHTML = "";
});

// Keyboard and screen reader users rely on the anchor's state and on focus
// coming back to the anchor; nothing else shows them the popover closed.
describe("hac-popover", () => {
  it("links the anchor and toggles on click", async () => {
    const { popover, anchor } = await mount();
    expect(anchor.getAttribute("aria-expanded")).toBe("false");

    anchor.click();
    await popover.updateComplete;
    expect(popover.open).toBe(true);
    expect(anchor.getAttribute("aria-expanded")).toBe("true");

    anchor.click();
    await popover.updateComplete;
    expect(popover.open).toBe(false);
    expect(anchor.getAttribute("aria-expanded")).toBe("false");
  });

  it("returns focus to the anchor on Escape from inside", async () => {
    const { popover, anchor, link } = await mount();
    anchor.click();
    await popover.updateComplete;
    link.focus();

    pressEscape();
    await popover.updateComplete;
    expect(popover.open).toBe(false);
    expect(document.activeElement).toBe(anchor);
  });

  it("closes when focus leaves the anchor and the content", async () => {
    const { popover, anchor, link, outside } = await mount();
    anchor.focus();
    anchor.click();
    await popover.updateComplete;

    link.focus();
    await popover.updateComplete;
    expect(popover.open).toBe(true);

    outside.focus();
    await popover.updateComplete;
    expect(popover.open).toBe(false);
  });

  it("stays open while focus is inside when the mouse leaves", async () => {
    const { popover, anchor, link } = await mount();
    popover.trigger = "hover";
    const mouse = (type: string) =>
      anchor.dispatchEvent(new PointerEvent(type, { pointerType: "mouse" }));
    mouse("pointerenter");
    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });
    expect(popover.open).toBe(true);

    link.focus();
    mouse("pointerleave");
    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });
    expect(popover.open).toBe(true);
  });

  it("runs each transition once when one is cancelled", async () => {
    const { popover, anchor } = await mount();
    const fired: string[] = [];
    for (const type of ["show", "after-show", "hide", "after-hide"]) {
      popover.addEventListener(`hac-popover-${type}`, () => fired.push(type));
    }
    popover.addEventListener("hac-popover-hide", (ev) => ev.preventDefault(), {
      once: true,
    });

    anchor.click();
    await popover.updateComplete;
    popover.hide();
    await popover.updateComplete;
    await popover.updateComplete;
    expect(popover.open).toBe(true);
    expect(fired).toEqual(["show", "after-show", "hide"]);
  });

  // A picker cancels some hides; the popover must then behave as if still open
  it("keeps focus and pinning when a hide is cancelled", async () => {
    const { popover, anchor, link } = await mount();
    popover.addEventListener("hac-popover-hide", (ev) => ev.preventDefault(), {
      once: true,
    });
    anchor.click();
    await popover.updateComplete;
    link.focus();

    pressEscape();
    await popover.updateComplete;
    await popover.updateComplete;
    expect(popover.open).toBe(true);
    expect(document.activeElement).toBe(link);

    anchor.click();
    await popover.updateComplete;
    expect(popover.open).toBe(false);
  });

  // Lit re-renders can swap the anchor for a new element with the same id
  it("follows an anchor that was replaced", async () => {
    const { popover, anchor } = await mount();
    const replacement = document.createElement("button");
    anchor.replaceWith(replacement);
    replacement.id = "anchor";

    replacement.click();
    await popover.updateComplete;
    expect(popover.open).toBe(true);
    expect(replacement.getAttribute("aria-expanded")).toBe("true");
  });

  it("closes on an anchor click after opening from code", async () => {
    const { popover, anchor } = await mount();
    popover.show();
    await popover.updateComplete;

    anchor.click();
    await popover.updateComplete;
    expect(popover.open).toBe(false);
  });

  it("rebinds or closes when the anchor changes while open", async () => {
    const { popover, anchor } = await mount();
    anchor.click();
    await popover.updateComplete;

    const replacement = document.createElement("button");
    replacement.id = "anchor";
    anchor.replaceWith(replacement);
    // Browsers report the removal through ResizeObserver, which jsdom lacks
    window.dispatchEvent(new Event("resize"));
    await popover.updateComplete;
    expect(popover.open).toBe(true);
    expect(replacement.getAttribute("aria-expanded")).toBe("true");

    replacement.remove();
    window.dispatchEvent(new Event("resize"));
    await popover.updateComplete;
    await popover.updateComplete;
    expect(popover.open).toBe(false);
  });

  // A custom card may put the popover in a closed shadow root, which hides it
  // from the document's view of events and focus
  it("works inside a closed shadow root", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <button id="anchor">More info</button>
      <hac-popover for="anchor"><a id="link" href="#">Learn more</a></hac-popover>
    `;
    const popover = root.querySelector("hac-popover") as HacPopover;
    const anchor = root.getElementById("anchor") as HTMLElement;
    const link = root.getElementById("link") as HTMLElement;
    const press = (target: Element) =>
      target.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, composed: true })
      );
    const settle = () =>
      new Promise((resolve) => {
        setTimeout(resolve);
      });
    await popover.updateComplete;
    anchor.click();
    await popover.updateComplete;

    press(link);
    await settle();
    expect(popover.open).toBe(true);

    link.focus();
    pressEscape();
    await popover.updateComplete;
    expect(popover.open).toBe(false);
    expect(root.activeElement).toBe(anchor);

    anchor.click();
    await popover.updateComplete;
    press(document.body);
    await settle();
    expect(popover.open).toBe(false);
  });

  // Parents like a picker react differently to Escape than to a press outside
  it("tells why it closed", async () => {
    const { popover, anchor, outside } = await mount();
    const reasons: string[] = [];
    popover.addEventListener("hac-popover-after-hide", (ev) =>
      reasons.push(ev.detail.reason)
    );
    const closeWith = async (close: () => void) => {
      anchor.click();
      await popover.updateComplete;
      close();
      await popover.updateComplete;
    };

    await closeWith(() => anchor.click());
    await closeWith(pressEscape);
    await closeWith(() =>
      outside.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
    );
    await closeWith(() => popover.hide());
    expect(reasons).toEqual([
      "anchor-click",
      "escape-key",
      "click-outside",
      "programmatic",
    ]);
  });

  it("finds an anchor rendered after the popover", async () => {
    document.body.innerHTML = `<hac-popover for="late">Text</hac-popover>`;
    const popover = document.querySelector("hac-popover") as HacPopover;
    await popover.updateComplete;
    const anchor = document.createElement("button");
    anchor.id = "late";
    popover.before(anchor);

    popover.show();
    await popover.updateComplete;
    expect(popover.open).toBe(true);
    expect(anchor.getAttribute("aria-expanded")).toBe("true");
  });

  // Button components put the state on their inner button; on the host it
  // would be announced a second time
  it("hands aria-expanded to a button component as a property", async () => {
    document.body.innerHTML = `<hac-popover for="anchor">Text</hac-popover>`;
    const popover = document.querySelector("hac-popover") as HacPopover;
    // Stands in for a component that overrides the ariaExpanded property
    const anchor = document.createElement("span");
    anchor.id = "anchor";
    let expanded: string | null = null;
    Object.defineProperty(anchor, "ariaExpanded", {
      get: () => expanded,
      set: (value: string | null) => {
        expanded = value;
      },
    });
    popover.before(anchor);

    popover.show();
    await popover.updateComplete;
    expect(expanded).toBe("true");
    expect(anchor.hasAttribute("aria-expanded")).toBe(false);
  });
});
