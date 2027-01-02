import { describe, expect, it } from "vitest";
import {
  backgroundAppLoadFailureAction,
  isAppShownForRoute,
  isDeferredRetryBlockingRoute,
  isCurrentAppLoad,
  shouldApplyDeferredAppReload,
  shouldDeferAppReload,
  shouldDeferBackgroundAppReload,
  shouldInheritDeferredRetry,
  shouldLoadAppOnSlugChange,
  shouldQueueAppReloadWhileLoading,
  shouldReloadAppOnEvent,
  shouldRetryDeferredAppReload,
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

  it("retries in the foreground when it superseded the Reset reload", () => {
    // Reset's foreground reload for core_ssh is pending and this
    // background load superseded it, then failed: retry instead of
    // deferring or suppressing, or the form keeps pre-reset options.
    expect(
      backgroundAppLoadFailureAction("core_ssh", "core_ssh", "core_ssh")
    ).toBe("retry-foreground");
  });

  it("retries in the foreground when navigating A -> B", () => {
    // The foreground load from navigating to core_mosquitto is pending,
    // core_ssh is still shown, and the superseding background load for
    // core_mosquitto failed: retry, never suppress behind app A.
    expect(
      backgroundAppLoadFailureAction(
        "core_mosquitto",
        "core_ssh",
        "core_mosquitto"
      )
    ).toBe("retry-foreground");
    // Without a pending foreground load the same failure is an error,
    // not a suppressed refresh of the app on screen.
    expect(
      backgroundAppLoadFailureAction(undefined, "core_ssh", "core_mosquitto")
    ).toBe("error");
  });

  it("suppresses only a transient failure of the app on screen", () => {
    expect(
      backgroundAppLoadFailureAction(undefined, "core_ssh", "core_ssh")
    ).toBe("suppress");
    expect(
      backgroundAppLoadFailureAction(undefined, undefined, "core_ssh")
    ).toBe("error");
  });
});

describe("deferred reload retry and route rendering", () => {
  it("retries a failed deferred refresh when entering Configuration", () => {
    expect(
      shouldRetryDeferredAppReload("/core_ssh/info", "/core_ssh/config")
    ).toBe(true);
    expect(
      shouldRetryDeferredAppReload("/core_ssh/logs", "/core_ssh/config")
    ).toBe(true);
    expect(
      shouldRetryDeferredAppReload("/core_ssh/config", "/core_ssh/config")
    ).toBe(false);
    expect(
      shouldRetryDeferredAppReload("/core_ssh/info", "/core_mosquitto/config")
    ).toBe(false);
  });

  it("blocks the editors while a deferred retry is pending", () => {
    // The retry applies its response on arrival, so Configuration must
    // stay behind the loading screen until it settles; edits started
    // while it is pending would otherwise be discarded.
    expect(isDeferredRetryBlockingRoute(true, "/core_ssh/config")).toBe(true);
    expect(isDeferredRetryBlockingRoute(false, "/core_ssh/config")).toBe(false);
    // Other tabs hold no unsaved drafts and are not blocked.
    expect(isDeferredRetryBlockingRoute(true, "/core_ssh/info")).toBe(false);
    expect(isDeferredRetryBlockingRoute(true, "/core_ssh/logs")).toBe(false);
    expect(isDeferredRetryBlockingRoute(true, undefined)).toBe(false);
  });

  it("transfers a pending deferred retry to the newest load", () => {
    // A background event or foreground reload superseding the retry for
    // the same app inherits its blocking and forced-apply intent, so
    // the superseded retry cannot unblock the editors early and the
    // newest load cannot defer behind edits started meanwhile.
    expect(shouldInheritDeferredRetry(true, "core_ssh", "core_ssh")).toBe(true);
    // No pending retry: a plain load keeps its own defer behaviour.
    expect(shouldInheritDeferredRetry(false, "core_ssh", "core_ssh")).toBe(
      false
    );
    expect(shouldInheritDeferredRetry(false, undefined, "core_ssh")).toBe(
      false
    );
    // Another app's load never inherits the previous app's block.
    expect(shouldInheritDeferredRetry(true, "core_ssh", "core_mosquitto")).toBe(
      false
    );
    expect(shouldInheritDeferredRetry(true, undefined, "core_ssh")).toBe(false);
  });

  it("never shows the previous app under the new app's URL", () => {
    expect(isAppShownForRoute("core_ssh", "/core_ssh/info")).toBe(true);
    // Navigating A -> B: A is still held while B loads or fails.
    expect(isAppShownForRoute("core_ssh", "/core_mosquitto/info")).toBe(false);
    expect(isAppShownForRoute(undefined, "/core_ssh/info")).toBe(false);
    expect(isAppShownForRoute("core_ssh", "/")).toBe(false);
  });

  it("queues a job finishing during the initial load", () => {
    const jobDone = {
      type: "job",
      slug: "core_ssh",
      operation: "update",
      done: true,
    } as const;
    expect(shouldQueueAppReloadWhileLoading(jobDone, "core_ssh", true)).toBe(
      true
    );
    expect(shouldQueueAppReloadWhileLoading(jobDone, "core_ssh", false)).toBe(
      false
    );
    expect(
      shouldQueueAppReloadWhileLoading({ type: "store" }, "core_ssh", true)
    ).toBe(true);
    expect(
      shouldQueueAppReloadWhileLoading(
        {
          type: "job",
          slug: "core_mosquitto",
          operation: "update",
          done: true,
        },
        "core_ssh",
        true
      )
    ).toBe(false);
  });
});

describe("shouldLoadAppOnSlugChange", () => {
  it("loads when the slug changes, including to no slug", () => {
    expect(
      shouldLoadAppOnSlugChange("/core_ssh/info", "/core_mosquitto/info", false)
    ).toBe(true);
    // /config/app without a slug must reach the missing-app error
    // instead of keeping the previous app or the loading screen.
    expect(shouldLoadAppOnSlugChange("/core_ssh/info", "/", false)).toBe(true);
    expect(shouldLoadAppOnSlugChange("/", "/core_ssh/info", false)).toBe(true);
  });

  it("does not load for the same slug or during the initial load", () => {
    expect(
      shouldLoadAppOnSlugChange("/core_ssh/config", "/core_ssh/info", false)
    ).toBe(false);
    expect(
      shouldLoadAppOnSlugChange("/core_ssh/info", "/core_mosquitto/info", true)
    ).toBe(false);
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
