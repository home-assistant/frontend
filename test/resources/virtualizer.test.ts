import { FlowLayout } from "@lit-labs/virtualizer/layouts/flow.js";
import { beforeEach, describe, expect, it } from "vitest";

// Protects our patch of @lit-labs/virtualizer. Without it, lists with rows
// taller than the view, like the States tool with attributes, jump away from
// where someone scrolled to. A new version of the package has to keep these
// passing before the patch can go.

const VIEW_HEIGHT = 600;
const ROW_HEIGHT = 50;
const SCROLL_STEP = 300;

interface LayoutState {
  scrollSize: { height: number };
  scrollError?: { top: number };
  range: { first: number; last: number };
}

describe("virtualizer flow layout", () => {
  let layout: FlowLayout;
  let state: LayoutState;
  let scrollTop: number;
  let rendered: Set<number>;

  // Measures rows as they come into range, like the virtualizer does
  const render = (heights: number[]) => {
    layout.reflowIfNeeded();
    for (;;) {
      const { first, last } = state.range;
      const inRange =
        first === -1
          ? []
          : Array.from({ length: last - first + 1 }, (_, i) => first + i);
      const added = inRange.filter((index) => !rendered.has(index));
      rendered = new Set(inRange);
      if (!added.length) {
        return;
      }
      layout.updateItemSizes(
        Object.fromEntries(
          added.map((index) => [
            index,
            {
              width: 800,
              height: heights[index],
              marginTop: 0,
              marginRight: 0,
              marginBottom: 0,
              marginLeft: 0,
            },
          ])
        )
      );
      layout.reflowIfNeeded();
    }
  };

  // New items, whose rows all have to be measured
  const show = (heights: number[]) => {
    rendered = new Set();
    layout.items = heights.map(() => ({}));
    render(heights);
  };

  // The same rows with new data, like when a state changes
  const update = (heights: number[]) => {
    layout.items = heights.map(() => ({}));
    render(heights);
  };

  const scrollTo = (top: number, heights: number[]) => {
    scrollTop = top;
    layout.viewportScroll = { top, left: 0 };
    render(heights);
  };

  const expectSteadyScroll = (heights: number[], updating = false) => {
    const total = heights.reduce((sum, height) => sum + height, 0);
    const end = total - VIEW_HEIGHT;
    const positions = Array.from(
      { length: Math.ceil(end / SCROLL_STEP) },
      (_, i) => Math.min((i + 1) * SCROLL_STEP, end)
    );
    for (const top of [...positions, ...[...positions].reverse(), 0]) {
      scrollTo(top, heights);
      if (updating) {
        update(heights);
      }
      expect(scrollTop).toBeCloseTo(top);
      expect(state.range.first).not.toBe(-1);
    }
    expect(state.scrollSize.height).toBeCloseTo(total);
  };

  beforeEach(async () => {
    layout = new FlowLayout((message) => {
      if (message.type === "stateChanged") {
        state = message as unknown as LayoutState;
        // The virtualizer scrolls by the error the layout reports
        scrollTop -= state.scrollError?.top ?? 0;
      }
    });
    scrollTop = 0;
    // The layout applies its config in a microtask
    await Promise.resolve();
    layout.viewportSize = { width: 800, height: VIEW_HEIGHT };
  });

  // https://github.com/lit/lit/issues/4789
  it("forgets the sizes of rows a search removed", () => {
    show(Array(300).fill(ROW_HEIGHT));
    show([4000]);
    expectSteadyScroll([4000], true);
  });

  it("uses the known size of a row that comes back into range", () => {
    const heights = [3700, 3700, 200, 150, 150, 150];
    show(heights);
    expectSteadyScroll(heights);
  });

  // https://github.com/lit/lit/issues/5418
  it("does not scroll back to a row that is out of range", () => {
    const heights = [700, 70, 4200, 90];
    show(heights);
    expectSteadyScroll(heights);
  });
});
