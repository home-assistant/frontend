import { describe, expect, it } from "vitest";
import {
  shouldApplyDeferredAppReload,
  shouldDeferAppReload,
  shouldReloadAppOnEvent,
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

  it("applies the deferred refresh when leaving Configuration", () => {
    expect(
      shouldApplyDeferredAppReload("/core_ssh/config", "/core_ssh/info")
    ).toBe(true);
    expect(
      shouldApplyDeferredAppReload("/core_ssh/config", "/core_ssh/logs")
    ).toBe(true);
  });

  it("does not apply it while staying in Configuration or switching app", () => {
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
