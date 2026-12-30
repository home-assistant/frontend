import type { Connection, HassEntityStates } from "home-assistant-js-websocket";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectionMixin } from "../../src/state/connection-mixin";
import { HassBaseEl } from "../../src/state/hass-base-mixin";
import type { HomeAssistant } from "../../src/types";

vi.mock("../../src/util/brands-url", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  clearBrandsTokenRefresh: vi.fn(),
  fetchAndScheduleBrandsAccessToken: vi.fn(() => Promise.resolve(false)),
}));

const collState = vi.hoisted(() => ({
  value: undefined as HassEntityStates | undefined,
  reads: 0,
}));

vi.mock("home-assistant-js-websocket", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  entityStatesColl: () => ({
    get state() {
      collState.reads++;
      return collState.value;
    },
  }),
}));

class ConnectionElement extends connectionMixin(HassBaseEl) {
  public reconnect() {
    this.hassDisconnected();
    this.hassReconnected();
  }

  public connect(conn: Connection) {
    this.initializeHass({ data: { hassUrl: "" } } as any, conn);
  }

  public updateHass(obj: Partial<HomeAssistant>) {
    this._updateHass(obj);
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

// Protects the lazy `hass.states`: built on demand from the entity states
// collection, kept across other `hass` updates, and nothing subscribes to
// the states just because `hass` connected.
describe("connection mixin lazy states", () => {
  let element: ConnectionElement;
  let subscribeMessage: ReturnType<typeof vi.fn>;

  const pending = () =>
    new Promise<never>(() => {
      // never settles
    });

  beforeEach(() => {
    vi.useFakeTimers();
    subscribeMessage = vi.fn(pending);
    element = new ConnectionElement();
    element.connect({
      haVersion: "2026.12.0",
      connected: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      subscribeMessage,
      subscribeEvents: vi.fn(pending),
      sendMessagePromise: vi.fn(pending),
    } as unknown as Connection);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not subscribe to the entity states on connect", () => {
    expect(subscribeMessage).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ type: "subscribe_entities" })
    );
  });

  it("reads the states from the collection when asked", () => {
    collState.value = { "light.kitchen": {} } as unknown as HassEntityStates;
    expect(element.hass!.states).toBe(collState.value);

    collState.value = { "light.hall": {} } as unknown as HassEntityStates;
    expect(element.hass!.states).toBe(collState.value);
  });

  it("keeps the getter across other updates without reading it", () => {
    collState.reads = 0;
    element.updateHass({ language: "de" });

    expect(collState.reads).toBe(0);
    expect(element.hass!.language).toBe("de");
    collState.value = { "light.hall": {} } as unknown as HassEntityStates;
    expect(element.hass!.states).toBe(collState.value);
  });

  it("replaces the getter when states are given", () => {
    const states = { "light.demo": {} } as unknown as HassEntityStates;
    element.updateHass({ states });

    expect(element.hass!.states).toBe(states);
  });
});
