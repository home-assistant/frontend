import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactiveControllerHost } from "@lit/reactive-element/reactive-controller";
import type { HaChartBase } from "../../../src/components/chart/ha-chart-base";
import {
  LAYOUT_ANIMATION_TIMEOUT,
  NetworkLayoutController,
} from "../../../src/components/chart/network-layout-controller";

// A graph series without a view, so the view has nowhere to move. Reduced
// motion and a running force layout leave its animation off.
const createChart = (animated: boolean) => {
  const handlers = new Map<string, Set<() => void>>();
  const series = { isAnimationEnabled: () => animated };
  const on = (event: string, handler: () => void) => {
    if (!handlers.has(event)) {
      handlers.set(event, new Set());
    }
    handlers.get(event)!.add(handler);
  };
  const off = (event: string, handler: () => void) => {
    handlers.get(event)?.delete(handler);
  };
  return {
    handlers,
    isDisposed: () => false,
    getModel: () => ({ getSeriesByIndex: () => series }),
    // The animation frames share the handlers, with the frame event
    getZr: () => ({ animation: { on, off } }),
    on,
    off,
    trigger: (event: string) => {
      for (const handler of [...(handlers.get(event) ?? [])]) {
        handler();
      }
    },
  };
};

const setup = (options: { chart?: boolean; reducedMotion?: boolean } = {}) => {
  const chart = createChart(!options.reducedMotion);
  const baseChart = { chart, updateComplete: Promise.resolve(true) };
  const state = { treeLayout: false };
  const host = {
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  } as ReactiveControllerHost;
  const config = {
    chart: () =>
      options.chart === false
        ? undefined
        : (baseChart as unknown as HaChartBase),
    treeLayout: () => state.treeLayout,
    reducedMotion: () => options.reducedMotion ?? false,
    selectedNode: () => undefined,
    selectedNodeRoam: () => undefined,
    saveNodePositions: vi.fn(),
    moveStarted: vi.fn(),
    moveEnded: vi.fn(),
  };
  const controller = new NetworkLayoutController(host, config);
  const update = (treeLayout: boolean) => {
    state.treeLayout = treeLayout;
    controller.hostUpdate();
    controller.hostUpdated();
  };
  return { chart, host, config, controller, update };
};

describe("NetworkLayoutController", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not move the view on the first update", () => {
    const { config, controller, update } = setup();
    update(true);
    expect(controller.moving).toBe(false);
    expect(config.saveNodePositions).not.toHaveBeenCalled();
    expect(config.moveStarted).not.toHaveBeenCalled();
  });

  it("saves the positions of the force layout on a switch to the tree", () => {
    const { config, controller, update } = setup();
    update(false);
    update(true);
    expect(config.saveNodePositions).toHaveBeenCalledOnce();
    expect(controller.settling).toBe(false);
    expect(controller.moving).toBe(true);
  });

  it("keeps physics off until the nodes are back in the force layout", async () => {
    const { chart, config, controller, host, update } = setup();
    update(true);
    update(false);
    expect(controller.settling).toBe(true);
    expect(controller.moving).toBe(true);
    await vi.waitFor(() =>
      expect(chart.handlers.get("finished")?.size).toBe(1)
    );
    // The nodes keep their size on each frame of the move
    expect(chart.handlers.get("frame")?.size).toBe(1);
    chart.trigger("frame");
    chart.trigger("finished");
    expect(controller.settling).toBe(false);
    expect(controller.moving).toBe(false);
    expect(host.requestUpdate).toHaveBeenCalledOnce();
    expect(config.moveEnded).toHaveBeenCalledOnce();
    expect(chart.handlers.get("finished")?.size).toBe(0);
    expect(chart.handlers.get("frame")?.size).toBe(0);
  });

  it("stops waiting for the nodes after a timeout", async () => {
    const { chart, controller, update } = setup();
    update(true);
    update(false);
    await vi.waitFor(() =>
      expect(chart.handlers.get("finished")?.size).toBe(1)
    );
    vi.advanceTimersByTime(LAYOUT_ANIMATION_TIMEOUT);
    expect(controller.settling).toBe(false);
    expect(controller.moving).toBe(false);
    expect(chart.handlers.get("finished")?.size).toBe(0);
  });

  it("does not wait without a chart or with reduced motion", async () => {
    for (const options of [{ chart: false }, { reducedMotion: true }]) {
      const { config, controller, update } = setup(options);
      update(true);
      update(false);
      // eslint-disable-next-line no-await-in-loop
      await vi.waitFor(() => expect(config.moveEnded).toHaveBeenCalledOnce());
      expect(controller.settling).toBe(false);
      expect(controller.moving).toBe(false);
    }
  });

  it("ends a selection at once when the view stays", async () => {
    const { chart, config, controller } = setup();
    controller.moveToSelectedNode();
    expect(controller.moving).toBe(true);
    expect(config.moveStarted).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(config.moveEnded).toHaveBeenCalledOnce());
    expect(controller.moving).toBe(false);
    expect(chart.handlers.get("finished")).toBeUndefined();
  });

  it("waits for the nodes of a layout switch that a selection replaces", async () => {
    const { chart, config, controller, update } = setup();
    update(true);
    update(false);
    controller.moveToSelectedNode();
    await vi.waitFor(() =>
      expect(chart.handlers.get("finished")?.size).toBe(1)
    );
    expect(controller.settling).toBe(true);
    chart.trigger("finished");
    expect(controller.settling).toBe(false);
    expect(config.moveEnded).toHaveBeenCalledOnce();
  });

  it("clears its state when the host disconnects", async () => {
    const { chart, config, controller, update } = setup();
    update(true);
    update(false);
    await vi.waitFor(() =>
      expect(chart.handlers.get("finished")?.size).toBe(1)
    );
    controller.hostDisconnected();
    expect(controller.settling).toBe(false);
    expect(controller.moving).toBe(false);
    expect(chart.handlers.get("finished")?.size).toBe(0);
    expect(chart.handlers.get("frame")?.size).toBe(0);
    vi.advanceTimersByTime(LAYOUT_ANIMATION_TIMEOUT);
    expect(config.moveEnded).not.toHaveBeenCalled();
  });
});
