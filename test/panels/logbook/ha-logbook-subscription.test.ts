import { afterEach, describe, expect, it, vi } from "vitest";
import type { LogbookStreamMessage } from "../../../src/data/logbook";
import { provideHass } from "../../../src/fake_data/provide_hass";
import "../../../src/panels/logbook/ha-logbook";

// A logbook stream keeps sending until the backend confirms the unsubscribe.
// When the logbook is moved while its first subscription is still loading,
// like a dashboard card laid out again during a page load, the history of
// that subscription must not be added to the history of the next one.

type Callback = (message: LogbookStreamMessage, subscriptionId: number) => void;

const subscriptions: { callback: Callback; subscriptionId: number }[] = [];

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe = vi.fn();

    unobserve = vi.fn();

    disconnect = vi.fn();
  }
);

vi.mock("../../../src/data/logbook", async (importOriginal) => {
  const actual = await importOriginal<object>();
  return {
    ...actual,
    subscribeLogbook: vi.fn(
      (
        _connection: unknown,
        callback: Callback,
        _startDate: string,
        _endDate: string,
        subscriptionId: number
      ) => {
        subscriptions.push({ callback, subscriptionId });
        return Promise.resolve(() => undefined);
      }
    ),
  };
});

const now = Date.now() / 1000;
const history: LogbookStreamMessage = {
  events: [0, 1, 2].map((i) => ({
    when: now - 600 * (3 - i),
    entity_id: "light.bed_light",
    state: i % 2 ? "off" : "on",
    name: "Bed light",
  })),
  start_time: now - 86400,
  end_time: now,
} as LogbookStreamMessage;

const send = (index: number) =>
  subscriptions[index].callback(history, subscriptions[index].subscriptionId);

describe("ha-logbook subscription", () => {
  afterEach(() => {
    subscriptions.length = 0;
    document.body.innerHTML = "";
  });

  it("shows each entry once after a move while loading", async () => {
    const host = document.createElement("div");
    const hass = provideHass(host);
    hass.mockWS("trace/contexts", () => ({}));
    hass.mockWS("config/auth/list", () => []);
    document.body.append(host);

    const logbook = document.createElement("ha-logbook");
    logbook.time = { recent: 86400 };
    logbook.entityIds = ["light.bed_light"];
    host.append(logbook);
    await logbook.updateComplete;
    expect(subscriptions).toHaveLength(1);

    logbook.remove();
    // The first stream sends its history before its unsubscribe goes through
    send(0);
    host.append(logbook);
    await logbook.updateComplete;
    expect(subscriptions).toHaveLength(2);

    send(1);
    expect(logbook.getEntries()).toHaveLength(history.events.length);
  });
});
