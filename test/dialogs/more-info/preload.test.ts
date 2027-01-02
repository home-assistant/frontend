import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadMoreInfoDialog,
  scheduleMoreInfoPreload,
} from "../../../src/dialogs/more-info/show-ha-more-info-dialog";

describe("More info preload", () => {
  const imported = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestIdleCallback", undefined);
    imported.mockClear();
    vi.doMock("../../../src/dialogs/more-info/ha-more-info-dialog", () => {
      imported();
      return {};
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock("../../../src/dialogs/more-info/ha-more-info-dialog");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("yields to the first frame and waits for idle time", async () => {
    const idle = vi.fn<(callback: () => void) => void>();
    vi.stubGlobal("requestIdleCallback", idle);
    scheduleMoreInfoPreload();
    vi.advanceTimersToNextFrame();
    vi.advanceTimersByTime(200);
    expect(idle).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(idle).toHaveBeenCalledOnce();
    expect(imported).not.toHaveBeenCalled();

    idle.mock.calls[0][0]();
    await vi.waitFor(() => expect(imported).toHaveBeenCalledOnce());
  });

  it("still preloads without requestIdleCallback", async () => {
    scheduleMoreInfoPreload();
    vi.advanceTimersToNextFrame();
    expect(imported).not.toHaveBeenCalled();
    vi.runAllTimers();
    await vi.waitFor(() => expect(imported).toHaveBeenCalledOnce());
  });

  it("lets a tap load the dialog before the scheduled work", async () => {
    scheduleMoreInfoPreload();
    await loadMoreInfoDialog();
    expect(imported).toHaveBeenCalledOnce();

    vi.spyOn(customElements, "get").mockReturnValue(HTMLElement);
    vi.runAllTimers();
    expect(customElements.get).toHaveBeenCalledWith("ha-more-info-dialog");
    expect(imported).toHaveBeenCalledOnce();
  });
});
