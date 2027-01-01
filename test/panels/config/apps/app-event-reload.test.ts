import { describe, expect, it } from "vitest";
import {
  isCurrentAppLoad,
  shouldApplyDeferredAppReload,
  shouldDeferAppReload,
  shouldDeferBackgroundAppReload,
  shouldReloadAppOnEvent,
  shouldSuppressBackgroundAppError,
} from "../../../../src/panels/config/apps/common/app-event-reload";

describe("shouldReloadAppOnEvent", () => {
  it("reloads when a job for this app is done", () => {
    expect(
      shouldReloadAppOnEvent(
        { type: "job", slug: "core_ssh", operation: "update", done: true },
        "core_ssh"
      )
    ).toBe(true);
  });

  it("does not reload while the job is still running", () => {
    expect(
      shouldReloadAppOnEvent(
        { type: "job", slug: "core_ssh", operation: "update", done: false },
        "core_ssh"
      )
    ).toBe(false);
  });

  it("does not reload for another app's job", () => {
    expect(
      shouldReloadAppOnEvent(
        {
          type: "job",
          slug: "core_mosquitto",
          operation: "update",
          done: true,
        },
        "core_ssh"
      )
    ).toBe(false);
  });

  it("reloads after a store reload", () => {
    expect(shouldReloadAppOnEvent({ type: "store" }, "core_ssh")).toBe(true);
  });

  it("does not reload on app state events", () => {
    expect(
      shouldReloadAppOnEvent(
        { type: "app", slug: "core_ssh", update: {} },
        "core_ssh"
      )
    ).toBe(false);
  });
});

describe("deferred app reload", () => {
  it("defers a background refresh while the Configuration tab is open", () => {
    expect(shouldDeferAppReload("/core_ssh/config")).toBe(true);
    expect(shouldDeferAppReload("/core_ssh/info")).toBe(false);
    expect(shouldDeferAppReload("/core_ssh")).toBe(false);
    expect(shouldDeferAppReload(undefined)).toBe(false);
  });

  it("fetches again after a deferred refresh when leaving Configuration", () => {
    expect(
      shouldApplyDeferredAppReload("/core_ssh/config", "/core_ssh/info")
    ).toBe(true);
    expect(
      shouldApplyDeferredAppReload("/core_ssh/config", "/core_ssh/logs")
    ).toBe(true);
  });

  it("does not fetch again while staying in Configuration or switching app", () => {
    expect(
      shouldApplyDeferredAppReload("/core_ssh/config", "/core_ssh/config")
    ).toBe(false);
    expect(
      shouldApplyDeferredAppReload("/core_ssh/config", "/core_mosquitto/info")
    ).toBe(false);
    expect(
      shouldApplyDeferredAppReload("/core_ssh/info", "/core_ssh/config")
    ).toBe(false);
  });
});

describe("background reload races", () => {
  it("does not defer when it supersedes a pending foreground reload", () => {
    // Reset's foreground reload is pending for this app, so the newer
    // background response must apply instead of deferring, otherwise the
    // form keeps its pre-reset options.
    expect(
      shouldDeferBackgroundAppReload("/core_ssh/config", "core_ssh", "core_ssh")
    ).toBe(false);
  });

  it("defers on Configuration without a pending foreground reload", () => {
    expect(
      shouldDeferBackgroundAppReload("/core_ssh/config", "core_ssh", undefined)
    ).toBe(true);
    expect(
      shouldDeferBackgroundAppReload(
        "/core_ssh/config",
        "core_ssh",
        "core_mosquitto"
      )
    ).toBe(true);
    expect(
      shouldDeferBackgroundAppReload("/core_ssh/info", "core_ssh", undefined)
    ).toBe(false);
  });

  it("suppresses a background failure only for the app on screen", () => {
    expect(shouldSuppressBackgroundAppError("core_ssh", "core_ssh")).toBe(true);
    // Navigating A -> B: B's failed background load must not be hidden
    // just because A is still shown under B's URL.
    expect(shouldSuppressBackgroundAppError("core_ssh", "core_mosquitto")).toBe(
      false
    );
    expect(shouldSuppressBackgroundAppError(undefined, "core_ssh")).toBe(false);
  });
});

describe("isCurrentAppLoad", () => {
  it("accepts the latest load for the app on screen", () => {
    expect(isCurrentAppLoad(3, 3, "core_ssh", "core_ssh")).toBe(true);
  });

  it("rejects a background load superseded by a foreground reload", () => {
    // Background refresh started first (generation 2), the save-triggered
    // foreground reload advanced the shared counter to 3.
    expect(isCurrentAppLoad(2, 3, "core_ssh", "core_ssh")).toBe(false);
  });

  it("rejects a load for an app that is no longer on screen", () => {
    expect(isCurrentAppLoad(3, 3, "core_ssh", "core_mosquitto")).toBe(false);
    expect(isCurrentAppLoad(3, 3, "core_ssh", undefined)).toBe(false);
  });
});
