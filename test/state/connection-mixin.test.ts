import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectionMixin } from "../../src/state/connection-mixin";
import { HassBaseEl } from "../../src/state/hass-base-mixin";
import type { HomeAssistant } from "../../src/types";

vi.mock("../../src/util/brands-url", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  clearBrandsTokenRefresh: vi.fn(),
  fetchAndScheduleBrandsAccessToken: vi.fn(() => Promise.resolve(false)),
}));

class ConnectionElement extends connectionMixin(HassBaseEl) {
  public reconnect() {
    this.hassDisconnected();
    this.hassReconnected();
  }
}
customElements.define("test-connection-element", ConnectionElement);

declare global {
  interface HTMLElementTagNameMap {
    "test-connection-element": ConnectionElement;
  }
}

describe("connection mixin backend ping", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("pings the backend again after a reconnect", () => {
    const ping = vi.fn(() => Promise.resolve());
    const element = new ConnectionElement();
    element.hass = {
      connected: true,
      connection: { ping },
      callWS: vi.fn(() => Promise.resolve({})),
    } as unknown as HomeAssistant;

    element.reconnect();
    vi.advanceTimersByTime(30000);

    expect(ping).toHaveBeenCalledTimes(1);
  });
});
