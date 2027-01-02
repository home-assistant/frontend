import type { ReactiveControllerHost } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LightEntity } from "../../../src/data/light";
import { LightColorMode } from "../../../src/data/light";
import { LightRequestController } from "../../../src/state-control/light/light-request-controller";

const createHost = () =>
  Object.assign(new EventTarget(), {
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  }) as unknown as ReactiveControllerHost & HTMLElement;

const light = (brightness?: number, entityId = "light.living_room") =>
  ({
    entity_id: entityId,
    state: brightness ? "on" : "off",
    attributes: { color_mode: LightColorMode.BRIGHTNESS, brightness },
  }) as LightEntity;

const success = () => Promise.resolve();

describe("LightRequestController", () => {
  const full = { brightness: 255 };
  let host: ReturnType<typeof createHost>;
  let controller: LightRequestController;

  // Reports each brightness in turn, starting from the first one
  const report = (...states: LightEntity[]) => {
    for (let i = 1; i < states.length; i++) {
      controller.stateChanged(states[i], states[i - 1]);
    }
  };

  const listen = () => {
    const listener = vi.fn();
    host.addEventListener("light-control-changed", (ev) =>
      listener((ev as CustomEvent).detail)
    );
    return listener;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    host = createHost();
    controller = new LightRequestController(host, "brightness");
  });

  afterEach(() => {
    controller.clear();
    vi.useRealTimers();
  });

  it("keeps the request while the light is changing", () => {
    controller.send(full, light(77), success);
    report(light(77), light(140), light(200));
    expect(controller.request).toEqual(full);
  });

  it("keeps the request when the light passes other values after reporting the requested one", () => {
    controller.send(full, light(77), success);
    report(light(77), light(255));
    vi.advanceTimersByTime(500);
    report(light(255), light(140));
    expect(controller.request).toEqual(full);

    report(light(140), light(255));
    vi.advanceTimersByTime(1500);
    expect(controller.request).toBeUndefined();
  });

  it("ends the request when the light never reaches the value", () => {
    controller.send(full, light(77), success);
    report(light(77), light(200));
    vi.advanceTimersByTime(4999);
    expect(controller.request).toEqual(full);
    vi.advanceTimersByTime(1);
    expect(controller.request).toBeUndefined();
  });

  it("ends the request when the call fails", async () => {
    controller.send(full, light(77), () => Promise.reject(new Error()));
    await vi.advanceTimersByTimeAsync(0);
    expect(controller.request).toBeUndefined();
  });

  it("keeps a newer request when an older call fails", async () => {
    let failFirst!: (err: Error) => void;
    controller.send(
      { brightness: 128 },
      light(77),
      () =>
        new Promise((_resolve, reject) => {
          failFirst = reject;
        })
    );
    vi.advanceTimersByTime(4000);
    controller.send(full, light(77), success);
    failFirst(new Error());
    await vi.advanceTimersByTimeAsync(4000);
    expect(controller.request).toEqual(full);
  });

  it("keeps the request while a light that was off turns on", () => {
    controller.send(full, light(), success);
    report(light(), light(77));
    expect(controller.request).toEqual(full);
  });

  it("ends the request when the light turns off or another light is shown", () => {
    controller.send(full, light(77), success);
    report(light(77), light());
    expect(controller.request).toBeUndefined();

    controller.send(full, light(77), success);
    report(light(77), light(77, "light.kitchen"));
    expect(controller.request).toBeUndefined();
  });

  it("updates the light at most twice a second while a value is picked", () => {
    const calls: number[] = [];
    const drag = (brightness: number) =>
      controller.setDrag({ brightness }, async () => {
        calls.push(brightness);
      });
    drag(80);
    drag(90);
    drag(100);
    expect(calls).toEqual([80]);
    vi.advanceTimersByTime(500);
    expect(calls).toEqual([80, 100]);
  });

  it.each([
    ["a value is requested", () => controller.send(full, light(77), success)],
    ["the drag is canceled", () => controller.setDrag(undefined)],
    ["the control is removed", () => controller.hostDisconnected()],
  ])("sends no older picked value after %s", (_name, end) => {
    const call = vi.fn(success);
    controller.setDrag({ brightness: 80 }, call);
    controller.setDrag({ brightness: 90 }, call);
    end();
    vi.advanceTimersByTime(1000);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("is only late when the light takes long to respond", () => {
    const listener = listen();
    controller.send(full, light(77), success);
    vi.advanceTimersByTime(999);
    expect(listener).toHaveBeenLastCalledWith({
      request: full,
      status: "sent",
    });
    vi.advanceTimersByTime(1);
    expect(listener).toHaveBeenLastCalledWith({
      request: full,
      status: "late",
    });
  });

  it("does not become late after the light reported the value", () => {
    const listener = listen();
    controller.send(full, light(77), success);
    report(light(77), light(255), light(140));
    vi.advanceTimersByTime(1500);
    expect(listener).toHaveBeenLastCalledWith({
      request: full,
      status: "settling",
    });
  });

  it("drops the request when a new value is dragged, and reports both", () => {
    const listener = listen();
    controller.send(full, light(77), success);
    expect(listener).toHaveBeenLastCalledWith({
      request: full,
      status: "sent",
    });

    const drag = { brightness: 100 };
    controller.setDrag(drag);
    expect(listener).toHaveBeenLastCalledWith({ drag });
    expect(controller.request).toBeUndefined();
  });
});
