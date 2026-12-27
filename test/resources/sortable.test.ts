import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SortableInstance } from "../../src/resources/sortable";
import Sortable from "../../src/resources/sortable";

// Covers patches/sortablejs: a touch drag has to scroll a container that is in
// a shadow tree around the list, like the one of the top app bar. The list is in
// the shadow tree of a panel, so the document only finds the panel at a point.
describe("sortable touch auto-scroll", () => {
  let panel: HTMLElement;
  let scroller: HTMLElement;
  let rows: HTMLElement[];
  let sortable: SortableInstance;

  beforeEach(() => {
    vi.useFakeTimers();

    panel = document.createElement("div");
    const panelShadow = panel.attachShadow({ mode: "open" });

    const host = document.createElement("div");
    const shadow = host.attachShadow({ mode: "open" });
    scroller = document.createElement("div");
    scroller.style.overflowY = "auto";
    scroller.appendChild(document.createElement("slot"));
    shadow.appendChild(scroller);

    const list = document.createElement("div");
    rows = [0, 1, 2].map(() => document.createElement("div"));
    list.append(...rows);
    host.appendChild(list);
    panelShadow.appendChild(host);
    document.body.appendChild(panel);

    // jsdom has no layout: a 100px high container with 1000px of content
    Object.defineProperties(scroller, {
      clientHeight: { value: 100 },
      scrollHeight: { value: 1000 },
    });
    scroller.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
    document.elementFromPoint = () => panel;
    panelShadow.elementFromPoint = () => rows[0];

    sortable = new Sortable(list, { forceAutoScrollFallback: true });
  });

  afterEach(() => {
    sortable.destroy();
    panel.remove();
    delete (document as Partial<Document>).elementFromPoint;
    vi.useRealTimers();
  });

  const touch = (type: string, clientY: number) =>
    rows[0].dispatchEvent(
      new PointerEvent(type, {
        pointerType: "touch",
        button: 0,
        clientX: 50,
        clientY,
        bubbles: true,
        cancelable: true,
        composed: true,
      })
    );

  // Browsers on phones have no native drag and drop, touch screens on
  // computers do
  it.each([true, false])(
    "scrolls until the drop (native drag and drop: %s)",
    (nativeDraggable) => {
      Object.assign(sortable, { nativeDraggable });

      touch("pointerdown", 50);
      touch("pointermove", 60);
      vi.advanceTimersByTime(50);
      touch("pointermove", 95);
      vi.advanceTimersByTime(200);
      expect(scroller.scrollTop).toBeGreaterThan(0);

      touch("pointerup", 95);
      const dropped = scroller.scrollTop;
      vi.advanceTimersByTime(200);
      expect(scroller.scrollTop).toBe(dropped);
    }
  );
});
