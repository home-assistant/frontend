import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HistoryStates } from "../../src/data/history";
import {
  computeHistoryUpdateDelay,
  countHistoryStates,
  createHistoryUpdateCoalescer,
} from "../../src/data/history";

const MAX_DELAY = 5 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const CHART_PIXELS = 1000;

describe("countHistoryStates", () => {
  it("adds up the states of every entity", () => {
    const state = { s: "1", lu: 1 };
    expect(
      countHistoryStates({
        "sensor.a": [state, state, state],
        "sensor.b": [state],
        "sensor.c": [],
      })
    ).toBe(4);
  });
});

describe("computeHistoryUpdateDelay", () => {
  it("never delays the update of a small history", () => {
    expect(
      computeHistoryUpdateDelay(99_999, 30 * DAY, CHART_PIXELS, MAX_DELAY)
    ).toBe(0);
  });

  it("waits at least one second for a large history over a short range", () => {
    expect(
      computeHistoryUpdateDelay(100_000, HOUR, CHART_PIXELS, MAX_DELAY)
    ).toBe(3600);
    expect(
      computeHistoryUpdateDelay(
        100_000,
        10 * 60 * 1000,
        CHART_PIXELS,
        MAX_DELAY
      )
    ).toBe(1000);
  });

  it("waits as long as a chart pixel covers on a longer range", () => {
    expect(
      computeHistoryUpdateDelay(500_000, DAY, CHART_PIXELS, MAX_DELAY)
    ).toBe(86_400);
    expect(
      computeHistoryUpdateDelay(500_000, DAY, 2 * CHART_PIXELS, MAX_DELAY)
    ).toBe(43_200);
  });

  it("never waits longer than the maximum delay", () => {
    expect(
      computeHistoryUpdateDelay(1_340_152, 30 * DAY, CHART_PIXELS, MAX_DELAY)
    ).toBe(MAX_DELAY);
  });
});

describe("createHistoryUpdateCoalescer", () => {
  const history = (value: string): HistoryStates => ({
    "sensor.a": [{ s: value, lu: 1 }],
  });

  let applied: string[];
  const coalescer = (delay: number) =>
    createHistoryUpdateCoalescer(
      (h) => applied.push(h["sensor.a"][0].s),
      () => delay
    );

  beforeEach(() => {
    applied = [];
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("applies every update right away when there is no delay", () => {
    const updates = coalescer(0);
    updates.update(history("1"));
    updates.update(history("2"));
    expect(applied).toEqual(["1", "2"]);
  });

  it("applies the first update right away and only the latest waiting one", () => {
    const updates = coalescer(1000);
    updates.update(history("1"));
    vi.advanceTimersByTime(300);
    updates.update(history("2"));
    vi.advanceTimersByTime(300);
    updates.update(history("3"));
    expect(applied).toEqual(["1"]);

    vi.advanceTimersByTime(399);
    expect(applied).toEqual(["1"]);
    vi.advanceTimersByTime(1);
    expect(applied).toEqual(["1", "3"]);

    vi.advanceTimersByTime(5000);
    expect(applied).toEqual(["1", "3"]);
  });

  it("keeps applying a steady stream once per delay", () => {
    const updates = coalescer(1000);
    for (let i = 0; i <= 10; i++) {
      updates.update(history(String(i)));
      vi.advanceTimersByTime(250);
    }
    // Each second applies the latest update sent before it
    expect(applied).toEqual(["0", "3", "7"]);
  });

  it("applies an update right away once the delay has passed", () => {
    const updates = coalescer(1000);
    updates.update(history("1"));
    vi.advanceTimersByTime(1500);
    updates.update(history("2"));
    expect(applied).toEqual(["1", "2"]);
  });

  it("drops a waiting update and ignores later ones once cancelled", () => {
    const updates = coalescer(1000);
    updates.update(history("1"));
    updates.update(history("2"));
    updates.cancel();
    updates.update(history("3"));
    vi.advanceTimersByTime(5000);
    expect(applied).toEqual(["1"]);
  });
});
