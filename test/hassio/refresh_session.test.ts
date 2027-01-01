import { afterEach, assert, beforeEach, describe, it, vi } from "vitest";
import {
  createHassioSession,
  refreshHassioSession,
} from "../../src/data/hassio/ingress";
import type { HomeAssistant } from "../../src/types";

interface IngressMessage {
  type: string;
  slug?: string;
  session?: string;
}

const record = (userId: string, session: string) =>
  JSON.stringify({ userId, session });

const cookie = (session: string) =>
  `ingress_session=${session};path=/api/hassio_ingress/;SameSite=Strict`;

describe("Hassio session", () => {
  let page: { cookie: string };
  let stored: Map<string, string>;
  let calls: IngressMessage[];

  // Supervisor accepts every session in `valid` and creates "new-session"
  const supervisor = (...valid: string[]) =>
    (async (msg: IngressMessage) => {
      calls.push(msg);
      if (msg.type === "supervisor/ingress/session") {
        return { session: "new-session" };
      }
      if (!valid.includes(msg.session!)) {
        throw new Error("Unauthorized");
      }
      return {};
    }) as unknown as HomeAssistant["callWS"];

  beforeEach(() => {
    page = { cookie: "untouched" };
    stored = new Map();
    calls = [];
    vi.stubGlobal("document", page);
    vi.stubGlobal("location", { protocol: "http:" });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("records a new session for its user and puts it in the cookie", async () => {
    await createHassioSession(supervisor(), "my_app", "ann");

    assert.deepEqual(
      [...stored],
      [["ingressSession", record("ann", "new-session")]]
    );
    assert.strictEqual(page.cookie, cookie("new-session"));
  });

  it("keeps no session but the last one, whoever it belongs to", async () => {
    stored.set("ingressSession", record("admin", "admins-session"));

    await createHassioSession(supervisor(), "my_app", "guest");

    assert.deepEqual(
      [...stored],
      [["ingressSession", record("guest", "new-session")]]
    );
  });

  it("keeps the user's newest session alive without writing the cookie", async () => {
    stored.set("ingressSession", record("ann", "newest-session"));

    const session = await refreshHassioSession(
      supervisor("own-session", "newest-session"),
      "my_app",
      "own-session",
      "ann"
    );

    assert.strictEqual(session, "newest-session");
    assert.deepEqual(calls, [
      {
        type: "supervisor/ingress/validate_session",
        session: "newest-session",
      },
    ]);
    assert.strictEqual(page.cookie, "untouched");
  });

  it("keeps the tab's own session when another user's is recorded", async () => {
    stored.set("ingressSession", record("bob", "bobs-session"));

    const session = await refreshHassioSession(
      supervisor("own-session", "bobs-session"),
      "my_app",
      "own-session",
      "ann"
    );

    assert.strictEqual(session, "own-session");
  });

  it("creates a new session when the newest one has expired", async () => {
    stored.set("ingressSession", record("ann", "expired-session"));

    const session = await refreshHassioSession(
      supervisor("own-session"),
      "my_app",
      "own-session",
      "ann"
    );

    assert.strictEqual(session, "new-session");
    assert.deepEqual(calls[1], {
      type: "supervisor/ingress/session",
      slug: "my_app",
    });
    assert.strictEqual(
      stored.get("ingressSession"),
      record("ann", "new-session")
    );
    assert.strictEqual(page.cookie, cookie("new-session"));
  });

  it("shares no session while the user is unknown", async () => {
    stored.set("ingressSession", record("ann", "someones-session"));

    await createHassioSession(supervisor(), "my_app", undefined);
    const session = await refreshHassioSession(
      supervisor("own-session", "someones-session"),
      "my_app",
      "own-session",
      undefined
    );

    assert.strictEqual(session, "own-session");
    assert.deepEqual([...stored], []);
  });

  it("keeps the tab's own session when storage is blocked", async () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    vi.stubGlobal("localStorage", {
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });

    assert.strictEqual(
      await createHassioSession(supervisor(), "my_app", "ann"),
      "new-session"
    );
    assert.strictEqual(
      await refreshHassioSession(
        supervisor("own-session"),
        "my_app",
        "own-session",
        "ann"
      ),
      "own-session"
    );
  });

  it("leaves no older record behind when storage is full", async () => {
    stored.set("ingressSession", record("ann", "older-session"));
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: (key: string) => stored.delete(key),
    });

    await createHassioSession(supervisor(), "my_app", "ann");

    assert.strictEqual(
      await refreshHassioSession(
        supervisor("older-session", "new-session"),
        "my_app",
        "new-session",
        "ann"
      ),
      "new-session"
    );
  });

  it("rejects when neither validation nor creation works", async () => {
    const callWS = (async () => {
      throw new Error("Connection lost");
    }) as unknown as HomeAssistant["callWS"];

    const result = await refreshHassioSession(
      callWS,
      "my_app",
      "own-session",
      "ann"
    ).then(
      () => "resolved",
      () => "rejected"
    );

    assert.strictEqual(result, "rejected");
  });
});
