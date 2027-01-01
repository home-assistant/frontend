import { describe, it, expect, afterEach } from "vitest";
import "../../src/components/ha-control-slider";
import type { HaControlSlider } from "../../src/components/ha-control-slider";

const createSlider = (props: Partial<HaControlSlider>): HaControlSlider => {
  const el = document.createElement("ha-control-slider") as HaControlSlider;
  Object.assign(el, props);
  return el;
};

let sliders: HaControlSlider[] = [];

const mountSlider = async (
  props: Partial<HaControlSlider>
): Promise<HaControlSlider> => {
  const el = createSlider(props);
  document.body.appendChild(el);
  sliders.push(el);
  await el.updateComplete;
  return el;
};

afterEach(() => {
  sliders.forEach((el) => el.remove());
  sliders = [];
});

describe("ha-control-slider value mapping", () => {
  afterEach(() => {
    document.dir = "ltr";
  });

  it("maps a vertical slider bottom-to-top in LTR", () => {
    const el = createSlider({ vertical: true, min: 0, max: 100 });
    expect(el.valueToPercentage(100)).toBe(1);
    expect(el.valueToPercentage(0)).toBe(0);
    expect(el.percentageToValue(1)).toBe(100);
  });

  it("does not invert a vertical slider in RTL", () => {
    document.dir = "rtl";
    const el = createSlider({ vertical: true, min: 0, max: 100 });
    // A vertical slider must ignore RTL: the top stays at the maximum.
    expect(el.valueToPercentage(100)).toBe(1);
    expect(el.percentageToValue(1)).toBe(100);
    expect(el.percentageToValue(0)).toBe(0);
  });

  it("still mirrors a horizontal slider in RTL", () => {
    document.dir = "rtl";
    const el = createSlider({ vertical: false, min: 0, max: 100 });
    expect(el.valueToPercentage(100)).toBe(0);
    expect(el.percentageToValue(0)).toBe(100);
  });

  it("keeps an explicitly inverted vertical slider inverted in both directions", () => {
    const el = createSlider({
      vertical: true,
      inverted: true,
      min: 0,
      max: 100,
    });
    expect(el.valueToPercentage(100)).toBe(0);
    document.dir = "rtl";
    expect(el.valueToPercentage(100)).toBe(0);
  });
});

describe("ha-control-slider pointer mapping", () => {
  it.each([
    { vertical: false, expected: 25 },
    { vertical: true, expected: 75 },
  ])(
    "maps taps on a scaled track (vertical: $vertical)",
    async ({ vertical, expected }) => {
      const el = await mountSlider({ vertical });
      const slider =
        el.shadowRoot!.querySelector<HTMLElement>('[role="slider"]')!;
      // A 200px track at 80% scale spans 160px in pointer coordinates.
      Object.defineProperty(slider, vertical ? "clientHeight" : "clientWidth", {
        value: 200,
      });
      slider.getBoundingClientRect = () =>
        vertical ? new DOMRect(10, 20, 40, 160) : new DOMRect(10, 20, 160, 40);

      const init = {
        bubbles: true,
        composed: true,
        clientX: vertical ? 30 : 50,
        clientY: vertical ? 60 : 40,
      };
      slider.dispatchEvent(new PointerEvent("pointerdown", init));
      slider.dispatchEvent(new PointerEvent("pointerup", init));

      expect(el.value).toBe(expected);
    }
  );
});

describe("ha-control-slider display rounding", () => {
  // A fan with 91 speeds reports percentage_step = 100 / 91 ≈ 1.0989, so a
  // stepped percentage such as 29 snaps to 26 * step = 28.5714…
  const FAN_STEP = 100 / 91;

  it("still snaps to the real step grid when rounding the display", async () => {
    const el = await mountSlider({
      step: FAN_STEP,
      value: 29,
      roundValue: true,
    });
    // Only the shown value is rounded; the handle keeps the fractional step, so
    // the number of speed steps (and keyboard granularity) is preserved.
    expect(el.steppedValue(29)).toBeCloseTo(28.5714, 3);
  });
});

describe("ha-control-slider step bounds", () => {
  // An input_number with min 1, max 99 and step 10: the step grid does not
  // divide the range, so snapping used to round past both bounds.
  const RANGE = { min: 1, max: 99, step: 10 };

  const pressKey = async (el: HaControlSlider, code: string) => {
    const slider = el.shadowRoot!.querySelector('[role="slider"]')!;
    const init = { code, bubbles: true, composed: true, cancelable: true };
    slider.dispatchEvent(new KeyboardEvent("keydown", init));
    slider.dispatchEvent(new KeyboardEvent("keyup", init));
    await el.updateComplete;
  };

  const changedValues = (el: HaControlSlider) => {
    const values: (number | undefined)[] = [];
    el.addEventListener("value-changed", (ev) => {
      values.push((ev as CustomEvent).detail.value);
    });
    return values;
  };

  it("snaps within the bounds instead of rounding past them", () => {
    const el = createSlider(RANGE);
    expect(el.steppedValue(99)).toBe(99);
    expect(el.steppedValue(1)).toBe(1);
    // Values away from the bounds still snap to the step grid.
    expect(el.steppedValue(44)).toBe(40);
    expect(el.steppedValue(46)).toBe(50);
  });

  it("stays inside the bounds along the whole pointer path", () => {
    // The pointer handlers compose these two, so they have to hold together.
    const el = createSlider(RANGE);
    expect(el.steppedValue(el.percentageToValue(1))).toBe(99);
    expect(el.steppedValue(el.percentageToValue(0))).toBe(1);
  });

  it("does not overshoot the maximum with a fractional step", () => {
    // A 91-speed fan: 91 * (100 / 91) used to land on 100.00000000000001.
    const el = createSlider({ min: 0, max: 100, step: 100 / 91 });
    expect(el.steppedValue(el.percentageToValue(1))).toBe(100);
  });

  it("keeps paging inside the bounds", async () => {
    const el = await mountSlider({ ...RANGE, value: 91 });
    const values = changedValues(el);
    await pressKey(el, "PageUp");
    expect(values).toEqual([99]);
    el.value = 1;
    await pressKey(el, "PageDown");
    expect(values).toEqual([99, 1]);
  });

  it("keeps arrow keys inside the bounds", async () => {
    const el = await mountSlider({ ...RANGE, value: 91 });
    const values = changedValues(el);
    await pressKey(el, "ArrowUp");
    expect(values).toEqual([99]);
    el.value = 1;
    await pressKey(el, "ArrowDown");
    expect(values).toEqual([99, 1]);
  });
});

describe("ha-control-slider keyboard focus", () => {
  const dispatch = (el: HaControlSlider, event: Event) =>
    el.shadowRoot!.querySelector('[role="slider"]')!.dispatchEvent(event);

  const key = (type: string) =>
    new KeyboardEvent(type, {
      code: "ArrowUp",
      bubbles: true,
      composed: true,
      cancelable: true,
    });

  const changedValues = (el: HaControlSlider) => {
    const values: (number | undefined)[] = [];
    el.addEventListener("value-changed", (ev) => {
      values.push((ev as CustomEvent).detail.value);
    });
    return values;
  };

  it("commits a held key's value when the slider loses focus", async () => {
    const el = await mountSlider({ min: 0, max: 100, value: 50 });
    const values = changedValues(el);
    dispatch(el, key("keydown"));
    dispatch(el, key("keydown"));
    dispatch(el, new FocusEvent("blur"));
    expect(values).toEqual([52]);
    dispatch(el, key("keyup"));
    expect(values).toEqual([52]);
  });

  it("does not commit again when the slider loses focus after the key is released", async () => {
    const el = await mountSlider({ min: 0, max: 100, value: 50 });
    const values = changedValues(el);
    dispatch(el, key("keydown"));
    dispatch(el, key("keyup"));
    dispatch(el, new FocusEvent("blur"));
    expect(values).toEqual([51]);
  });
});
