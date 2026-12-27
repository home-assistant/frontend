import { describe, expect, it } from "vitest";
import { parseSupervisorAppEvent } from "../../../src/data/supervisor/supervisor";

const jobEvent = (data: Record<string, unknown>) => ({
  event: "job",
  data: {
    name: "app_manager_install",
    reference: "core_ssh",
    done: true,
    parent_id: null,
    errors: [],
    ...data,
  },
});

const appStatus = {
  event: "app",
  slug: "core_ssh",
  state: "started",
  operation: null,
  name: "Terminal & SSH",
  version: "9.14.0",
  version_latest: "9.15.0",
  update_available: true,
  boot: "auto",
  watchdog: true,
  ingress_panel: true,
  protected: true,
  auto_update: false,
};

describe("parseSupervisorAppEvent", () => {
  it("parses legacy app state events", () => {
    expect(
      parseSupervisorAppEvent({
        event: "addon",
        slug: "core_ssh",
        state: "started",
      })
    ).toEqual({ type: "app", slug: "core_ssh", update: { state: "started" } });
  });

  it("parses the status of v2 app events", () => {
    expect(parseSupervisorAppEvent(appStatus)).toEqual({
      type: "app",
      slug: "core_ssh",
      update: {
        state: "started",
        version: "9.14.0",
        version_latest: "9.15.0",
        update_available: true,
        boot: "auto",
        watchdog: true,
        ingress_panel: true,
        protected: true,
        auto_update: false,
      },
    });
  });

  it("leaves out the state of a stopping app", () => {
    expect(
      parseSupervisorAppEvent({ ...appStatus, state: "stopping" })
    ).toEqual({
      type: "app",
      slug: "core_ssh",
      update: {
        version: "9.14.0",
        version_latest: "9.15.0",
        update_available: true,
        boot: "auto",
        watchdog: true,
        ingress_panel: true,
        protected: true,
        auto_update: false,
      },
    });
  });

  it("uses only the state and version of an app that is not installed", () => {
    expect(
      parseSupervisorAppEvent({
        ...appStatus,
        state: "unknown",
        version: null,
        update_available: false,
        boot: null,
      })
    ).toEqual({
      type: "app",
      slug: "core_ssh",
      update: { state: "unknown", version: null },
    });
  });

  it("parses store reloads", () => {
    expect(
      parseSupervisorAppEvent({ event: "store_reloaded", data: {} })
    ).toEqual({ type: "store" });
  });

  it("parses finished manager jobs with the legacy and the current name", () => {
    for (const name of ["app_manager_update", "addon_manager_update"]) {
      expect(parseSupervisorAppEvent(jobEvent({ name }))).toEqual({
        type: "job",
        slug: "core_ssh",
        operation: "update",
        done: true,
      });
    }
  });

  it("parses running manager jobs once they have a reference", () => {
    expect(parseSupervisorAppEvent(jobEvent({ done: false }))).toMatchObject({
      operation: "install",
      done: false,
    });
    expect(
      parseSupervisorAppEvent(jobEvent({ done: false, reference: null }))
    ).toBeUndefined();
  });

  it("parses manager jobs nested in other jobs, such as a backup restore", () => {
    expect(
      parseSupervisorAppEvent(
        jobEvent({ name: "app_manager_restore", parent_id: "abc" })
      )
    ).toMatchObject({ operation: "restore", done: true });
  });

  it("ignores child, start and unrelated jobs", () => {
    expect(
      parseSupervisorAppEvent(
        jobEvent({ name: "app_install", parent_id: "abc" })
      )
    ).toBeUndefined();
    expect(
      parseSupervisorAppEvent(jobEvent({ name: "app_start" }))
    ).toBeUndefined();
    expect(
      parseSupervisorAppEvent(jobEvent({ name: "backup_manager_full_backup" }))
    ).toBeUndefined();
    expect(
      parseSupervisorAppEvent({
        event: "supervisor_update",
        update_key: "addon",
      })
    ).toBeUndefined();
  });
});
