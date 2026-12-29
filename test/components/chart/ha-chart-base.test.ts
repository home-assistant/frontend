import { describe, expect, it, vi } from "vitest";
import "../../../src/components/chart/ha-chart-base";

const getInternals = (element: HTMLElement) =>
  element as unknown as Record<string, any>;

const createChart = () => {
  const element = document.createElement("ha-chart-base");
  const internals = getInternals(element);
  internals.data = [
    {
      id: "power",
      type: "line",
      data: [
        [0, 1],
        [1, 2],
        [2, 3],
      ],
    },
  ];
  internals.chart = { setOption: vi.fn(), getOption: vi.fn(() => ({})) };
  internals._createOptions = vi.fn(() => ({ title: {} }));
  const dispose = vi.fn();
  internals._sonification = { update: vi.fn(), dispose };
  const getSeries = vi.spyOn(internals, "_getSeries");
  return { element, internals, dispose, getSeries };
};

describe("ha-chart-base updates", () => {
  it("does not rebuild the series when only the options change", () => {
    const { internals, getSeries } = createChart();

    internals._applyChartUpdate(new Set(["options"]));

    expect(getSeries).not.toHaveBeenCalled();
    expect(internals.chart.setOption).toHaveBeenCalledWith(
      { title: {} },
      { replaceMerge: [] }
    );
  });

  it("drops the screen reader connection when the options change", () => {
    const { internals, dispose } = createChart();

    internals._applyChartUpdate(new Set(["options"]));

    expect(dispose).toHaveBeenCalledOnce();
    expect(internals._sonification).toBeUndefined();
  });

  it("rebuilds the series and drops the connection when a dataset is hidden", () => {
    const { internals, dispose, getSeries } = createChart();

    internals._applyChartUpdate(new Set(["_hiddenDatasets"]));

    expect(getSeries).toHaveBeenCalledOnce();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it("keeps the connection when only the data changes", () => {
    const { internals, dispose, getSeries } = createChart();

    internals._applyChartUpdate(new Set(["data"]));

    expect(getSeries).toHaveBeenCalledOnce();
    expect(dispose).not.toHaveBeenCalled();
  });

  it("only flags the hidden datasets when the legend hides a new one", () => {
    const { element, internals } = createChart();
    const requestUpdate = vi.spyOn(element as any, "requestUpdate");
    const hiddenUpdates = () =>
      requestUpdate.mock.calls.filter(([name]) => name === "_hiddenDatasets")
        .length;

    internals.options = { legend: { selected: { power: true } } };
    internals._updateHiddenStatsFromOptions(internals.options);
    expect(hiddenUpdates()).toBe(0);

    internals.options = { legend: { selected: { power: false } } };
    internals._updateHiddenStatsFromOptions(internals.options);
    expect(hiddenUpdates()).toBe(1);
    expect(internals._hiddenDatasets.has("power")).toBe(true);

    internals._updateHiddenStatsFromOptions(internals.options);
    expect(hiddenUpdates()).toBe(1);
  });
});

describe("chart zoom limits", () => {
  it.each([
    [40, 45, 30, 55],
    [0, 5, 0, 25],
    [97, 100, 75, 100],
  ])("keeps a short zoom from %i to %i in view", (start, end, from, to) => {
    const { element, internals } = createChart();
    internals.options = { minZoomSpan: 25 };
    internals.chart.dispatchAction = vi.fn();
    const onZoom = vi.fn();
    element.addEventListener("chart-zoom", onZoom);
    internals._handleDataZoomEvent({ start, end });
    expect(internals.chart.dispatchAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: "dataZoom", start: from, end: to }),
      { silent: true }
    );
    expect(internals._zoomRange).toEqual([from, to]);
    expect(onZoom.mock.calls[0][0].detail).toEqual({ start: from, end: to });
  });

  it("stays put when pinching at the minimum and still allows panning", () => {
    const { internals } = createChart();
    internals.options = { minZoomSpan: 25 };
    internals.chart.dispatchAction = vi.fn();
    internals._zoomRange = [30, 55];
    internals._handleDataZoomEvent({ start: 31, end: 40 });
    expect(internals._zoomRange).toEqual([30, 55]);
    internals._handleDataZoomEvent({ start: 35, end: 60 });
    expect(internals._zoomRange).toEqual([35, 60]);
  });

  it("only widens a previous zoom when the new options require it", () => {
    const { internals } = createChart();
    internals.chart.dispatchAction = vi.fn();
    internals._handleDataZoomEvent({ start: 40, end: 45 });
    expect(internals._zoomRange).toEqual([40, 45]);
    internals.options = { minZoomSpan: 25 };
    internals._applyChartUpdate(new Set(["options"]));
    expect(internals._zoomRange).toEqual([30, 55]);
  });
});
