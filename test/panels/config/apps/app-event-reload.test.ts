import { describe, expect, it } from "vitest";
import { shouldReloadAppOnEvent } from "../../../../src/panels/config/apps/common/app-event-reload";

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
