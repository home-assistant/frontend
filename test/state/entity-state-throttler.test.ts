import { afterEach, describe, expect, it, vi } from "vitest";
import { EntityStateThrottler } from "../../src/state/entity-state-throttler";

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: hidden,
  });
};

describe("EntityStateThrottler", () => {
  afterEach(() => {
    setHidden(false);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps fast devices unthrottled and scales slow devices within [16, 1000] ms", () => {
    const throttler = new EntityStateThrottler();
    expect(throttler.getThrottleMs()).toBe(0);

    // 1.5 ms / 0.12 = 12.5 ms (< 16 ms deadband) -> stays 0
    throttler.recordSample(1.5);
    expect(throttler.getThrottleMs()).toBe(0);

    // First slow sample updates EMA: 0.25 * 30 + 0.75 * 1.5 = 8.625 -> 72 ms
    throttler.recordSample(30);
    expect(throttler.getThrottleMs()).toBe(72);

    // Large spike is winsorized at 200 ms and capped at 1000 ms
    const slow = new EntityStateThrottler();
    slow.recordSample(500);
    expect(slow.getThrottleMs()).toBe(1000);
  });

  it("returns Infinity while hidden and skips measuring resume flushes", () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.stubGlobal("MessageChannel", undefined);

    const throttler = new EntityStateThrottler();
    // Initial snapshot render is not measured
    throttler.measureUpdate(() => {
      now += 150;
    });
    expect(throttler.getThrottleMs()).toBe(0);

    // Hide then resume
    setHidden(true);
    expect(throttler.getThrottleMs()).toBe(Infinity);
    throttler.onHidden();

    // Respect opt-out when background suspension is disabled
    const noSuspend = new EntityStateThrottler(() => false);
    noSuspend.recordSample(24);
    expect(noSuspend.getThrottleMs()).toBe(200);

    setHidden(false);
    throttler.onVisible();
    // Resume flush should not pollute EMA
    throttler.measureUpdate(() => {
      now += 120;
    });
    expect(throttler.getThrottleMs()).toBe(0);

    // Next normal update is measured
    throttler.measureUpdate(() => {
      now += 24;
    });
    expect(throttler.getThrottleMs()).toBe(200);
  });

  it("bypasses throttle during the user-action window", () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);

    const throttler = new EntityStateThrottler();
    throttler.recordSample(36);
    expect(throttler.getThrottleMs()).toBe(300);

    throttler.markUserAction();
    expect(throttler.getThrottleMs()).toBe(0);

    now += 1999;
    expect(throttler.getThrottleMs()).toBe(0);

    now += 1;
    expect(throttler.getThrottleMs()).toBe(300);
  });

  it("measures JS + paint cost via split MessageChannel + rAF probe", () => {
    let now = 100;
    vi.spyOn(performance, "now").mockImplementation(() => now);

    const portCallbacks: (() => void)[] = [];
    class FakeMessageChannel {
      port1: {
        onmessage: ((ev: { data: unknown }) => void) | null;
        close: ReturnType<typeof vi.fn>;
      } = {
        onmessage: null,
        close: vi.fn(),
      };

      port2 = {
        postMessage: (data: unknown) => {
          portCallbacks.push(() => this.port1.onmessage?.({ data }));
        },
        close: vi.fn(),
      };
    }

    let rafCb: FrameRequestCallback | undefined;
    vi.stubGlobal("MessageChannel", FakeMessageChannel);
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        rafCb = cb;
        return 1;
      })
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());

    const throttler = new EntityStateThrottler();
    throttler.measureUpdate(() => undefined); // skip initial

    throttler.measureUpdate(() => {
      now += 10; // sync + Lit microtask work = 10 ms
    });
    // mcA fires after microtasks
    now += 2; // +2 ms microtasks -> jsMs = 12
    portCallbacks.shift()!();

    // Waiting for vsync (8 ms idle wait — should NOT be counted!)
    now += 8;
    rafCb!(now);

    // Paint takes 6 ms before mcB fires -> total = 12 + 6 = 18 ms -> 18 / 0.12 = 150 ms
    now += 6;
    portCallbacks.shift()!();
    expect(throttler.getThrottleMs()).toBe(150);

    throttler.destroy();
  });
});
