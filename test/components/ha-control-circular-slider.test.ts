import { afterEach, describe, expect, it } from "vitest";
import "../../src/components/ha-control-circular-slider";
import type { HaControlCircularSlider } from "../../src/components/ha-control-circular-slider";

const setActiveValue = (slider: HaControlCircularSlider, value: number) =>
  (slider as unknown as Record<"_setActiveValue", (value: number) => void>)[
    "_setActiveValue"
  ](value);

const createSlider = async (low: number, high: number) => {
  const slider = document.createElement("ha-control-circular-slider");
  slider.dual = true;
  slider.min = 10;
  slider.max = 30;
  slider.low = low;
  slider.high = high;
  document.body.append(slider);
  await slider.updateComplete;
  return slider;
};

const drag = async (
  slider: HaControlCircularSlider,
  handle: "low" | "high",
  values: number[]
) => {
  slider._activeSlider = handle;
  values.forEach((value) => setActiveValue(slider, value));
  const handles = { low: slider._localLow, high: slider._localHigh };
  slider._activeSlider = undefined;
  await slider.updateComplete;
  return handles;
};

describe("ha-control-circular-slider range push", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("pushes high while low passes it and restores it when low comes back", async () => {
    const slider = await createSlider(20, 24);
    expect(await drag(slider, "low", [26, 22])).toEqual({ low: 22, high: 24 });
  });

  it("pushes low while high passes it and restores it when high comes back", async () => {
    const slider = await createSlider(20, 24);
    expect(await drag(slider, "high", [18, 23])).toEqual({ low: 20, high: 23 });
  });

  it("starts each drag from the handles' current positions", async () => {
    const slider = await createSlider(20, 24);
    await drag(slider, "low", [26]);
    // high now sits at 26, so a second drag of low back down leaves it there
    expect(await drag(slider, "low", [22])).toEqual({ low: 22, high: 26 });
  });
});

describe("ha-control-circular-slider stepping", () => {
  it("keeps a stepped value within min and max", async () => {
    const slider = await createSlider(20, 24);
    slider.max = 35;
    slider.step = 2;
    const stepped = (value: number) =>
      (slider as unknown as Record<"_steppedValue", (v: number) => number>)[
        "_steppedValue"
      ](value);
    // 35 rounds to 36 with a step of 2, past the maximum
    expect(stepped(35)).toBe(35);
    expect(stepped(33.2)).toBe(34);
    document.body.innerHTML = "";
  });
});
