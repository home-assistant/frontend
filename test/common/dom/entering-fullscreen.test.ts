import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelEnteringFullscreen,
  claimFullscreenEnterHide,
  FULLSCREEN_ENTER_TIME,
  isEnteringFullscreen,
  startEnteringFullscreen,
} from "../../../src/common/dom/entering-fullscreen";

describe("entering-fullscreen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lets each stream through one hidden page per entering", () => {
    const streamA = {};
    const streamB = {};

    expect(claimFullscreenEnterHide(streamA)).toBe(false);

    // Each stream once, and the window counts from the last claim
    startEnteringFullscreen();
    vi.advanceTimersByTime(FULLSCREEN_ENTER_TIME - 100);
    expect(claimFullscreenEnterHide(streamA)).toBe(true);
    expect(claimFullscreenEnterHide(streamA)).toBe(false);
    vi.advanceTimersByTime(FULLSCREEN_ENTER_TIME - 100);
    expect(claimFullscreenEnterHide(streamB)).toBe(true);
    vi.advanceTimersByTime(FULLSCREEN_ENTER_TIME);
    expect(isEnteringFullscreen()).toBe(false);
    expect(claimFullscreenEnterHide({})).toBe(false);

    // Expired before any claim
    startEnteringFullscreen();
    vi.advanceTimersByTime(FULLSCREEN_ENTER_TIME);
    expect(claimFullscreenEnterHide(streamA)).toBe(false);

    startEnteringFullscreen();
    cancelEnteringFullscreen();
    expect(claimFullscreenEnterHide(streamA)).toBe(false);

    // A new entering lets the same stream through again
    startEnteringFullscreen();
    expect(claimFullscreenEnterHide(streamA)).toBe(true);
  });
});
