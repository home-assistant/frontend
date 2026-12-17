import { afterEach, describe, expect, it, vi } from "vitest";

import { executeDebugConsole } from "../../src/data/debug_console";

const createCallWS = () => vi.fn().mockResolvedValue({});

const sessionIdOf = (callWS: ReturnType<typeof vi.fn>) =>
  callWS.mock.calls[0][0].session_id;

afterEach(() => {
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("debug console session", () => {
  it("uses one session per user", async () => {
    const first = createCallWS();
    const again = createCallWS();
    const other = createCallWS();

    await executeDebugConsole(first, "alice", "1");
    await executeDebugConsole(again, "alice", "1");
    await executeDebugConsole(other, "bob", "1");

    expect(sessionIdOf(again)).toBe(sessionIdOf(first));
    expect(sessionIdOf(other)).not.toBe(sessionIdOf(first));
  });

  it("stores the session, so a reload continues it", async () => {
    const callWS = createCallWS();

    await executeDebugConsole(callWS, "carol", "1");

    expect(
      window.sessionStorage.getItem("tools-debug-console-session-carol")
    ).toBe(sessionIdOf(callWS));
  });

  it("works without storage", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage is blocked");
    });
    const callWS = createCallWS();

    await executeDebugConsole(callWS, "dave", "1");

    expect(sessionIdOf(callWS)).toEqual(expect.any(String));
  });
});

describe("debug console sessions across tabs", () => {
  // Each import is a tab of its own, sharing the session storage of the test.
  const openTab = async () => {
    vi.resetModules();
    return import("../../src/data/debug_console");
  };

  it("starts its own session in a tab opened from another one", async () => {
    const original = await openTab();
    const first = createCallWS();
    await original.executeDebugConsole(first, "erin", "1");

    // A tab opened from the original one gets a copy of its session storage.
    const copy = await openTab();
    const second = createCallWS();
    await copy.executeDebugConsole(second, "erin", "1");

    expect(sessionIdOf(second)).not.toBe(sessionIdOf(first));
    expect(
      window.sessionStorage.getItem("tools-debug-console-session-erin")
    ).toBe(sessionIdOf(second));
  });

  it("gives one of two tabs claiming a session at once a new one", async () => {
    window.sessionStorage.setItem(
      "tools-debug-console-session-grace",
      "copied"
    );

    // Both start before either of them knows the session is in use.
    const first = await openTab();
    const second = await openTab();
    const firstCallWS = createCallWS();
    const secondCallWS = createCallWS();
    await Promise.all([
      first.executeDebugConsole(firstCallWS, "grace", "1"),
      second.executeDebugConsole(secondCallWS, "grace", "1"),
    ]);

    const sessions = [sessionIdOf(firstCallWS), sessionIdOf(secondCallWS)];
    expect(sessions[0]).not.toBe(sessions[1]);
    expect(sessions).toContain("copied");
  });

  it("continues the session after a reload", async () => {
    // The tab that used it before the reload is gone.
    window.sessionStorage.setItem(
      "tools-debug-console-session-frank",
      "before-reload"
    );

    const reloaded = await openTab();
    const callWS = createCallWS();
    await reloaded.executeDebugConsole(callWS, "frank", "1");

    expect(sessionIdOf(callWS)).toBe("before-reload");
  });
});
