import { afterEach, assert, describe, it, vi } from "vitest";
import { refreshHassioSession } from "../../src/data/hassio/ingress";
import type { HomeAssistant } from "../../src/types";

interface IngressMessage {
  type: string;
  slug?: string;
  session?: string;
}

describe("Refresh hassio session", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps a valid session and puts it back in the cookie", async () => {
    const page = { cookie: "ingress_session=other-tab", hidden: true };
    vi.stubGlobal("document", page);
    vi.stubGlobal("location", { protocol: "http:" });
    const calls: IngressMessage[] = [];
    const callWS = (async (msg: IngressMessage) => {
      calls.push(msg);
      // the user switches to the tab while the session is being validated
      page.hidden = false;
      return {};
    }) as unknown as HomeAssistant["callWS"];

    const session = await refreshHassioSession(callWS, "my_app", "old-session");

    assert.strictEqual(session, "old-session");
    assert.deepEqual(calls, [
      { type: "supervisor/ingress/validate_session", session: "old-session" },
    ]);
    assert.strictEqual(
      global.document.cookie,
      "ingress_session=old-session;path=/api/hassio_ingress/;SameSite=Strict"
    );
  });

  it("leaves the cookie to the other tabs while hidden", async () => {
    vi.stubGlobal("document", {
      cookie: "ingress_session=other-tab",
      hidden: true,
    });
    const callWS = (async () => ({})) as unknown as HomeAssistant["callWS"];

    const session = await refreshHassioSession(callWS, "my_app", "old-session");

    assert.strictEqual(session, "old-session");
    assert.strictEqual(global.document.cookie, "ingress_session=other-tab");
  });

  it("creates a new session for the app when validation fails", async () => {
    vi.stubGlobal("document", {});
    vi.stubGlobal("location", { protocol: "http:" });
    const calls: IngressMessage[] = [];
    const callWS = (async (msg: IngressMessage) => {
      calls.push(msg);
      if (msg.type === "supervisor/ingress/validate_session") {
        throw new Error("Unauthorized");
      }
      return { session: "new-session" };
    }) as unknown as HomeAssistant["callWS"];

    const session = await refreshHassioSession(callWS, "my_app", "old-session");

    assert.strictEqual(session, "new-session");
    assert.deepEqual(calls, [
      { type: "supervisor/ingress/validate_session", session: "old-session" },
      { type: "supervisor/ingress/session", slug: "my_app" },
    ]);
    assert.strictEqual(
      global.document.cookie,
      "ingress_session=new-session;path=/api/hassio_ingress/;SameSite=Strict"
    );
  });

  it("rejects when neither validation nor creation works", async () => {
    const callWS = (async () => {
      throw new Error("Connection lost");
    }) as unknown as HomeAssistant["callWS"];

    const result = await refreshHassioSession(
      callWS,
      "my_app",
      "old-session"
    ).then(
      () => "resolved",
      () => "rejected"
    );

    assert.strictEqual(result, "rejected");
  });
});
