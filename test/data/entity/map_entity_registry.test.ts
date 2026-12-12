import type { Connection } from "home-assistant-js-websocket";
import { describe, expect, it, vi } from "vitest";
import { subscribeMapEntityRegistry } from "../../../src/data/entity/entity_registry";

const subscribe = () => {
  let fireEvent: (data?: { entity_id: string }) => void = () => undefined;
  const conn = {
    sendMessagePromise: vi.fn(async () => []),
    subscribeEvents: vi.fn(
      async (cb: (ev: { data?: { entity_id: string } }) => void) => {
        fireEvent = (data) => cb({ data });
        return () => undefined;
      }
    ),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  } as unknown as Connection;

  subscribeMapEntityRegistry(conn, () => undefined);
  return { conn, fireEvent: (data?: { entity_id: string }) => fireEvent(data) };
};

// Maps only need zones, persons and trackers, so any other registry change
// should not refetch the list.
describe("subscribeMapEntityRegistry", () => {
  it("refetches only when a zone, person or tracker changes", () => {
    const { conn, fireEvent } = subscribe();
    expect(conn.sendMessagePromise).toHaveBeenCalledExactlyOnceWith({
      type: "config/entity_registry/list",
      include: { domains: ["zone", "person", "device_tracker"] },
    });

    fireEvent({ entity_id: "light.kitchen" });
    expect(conn.sendMessagePromise).toHaveBeenCalledTimes(1);

    fireEvent({ entity_id: "device_tracker.phone" });
    expect(conn.sendMessagePromise).toHaveBeenCalledTimes(2);
  });

  // The demo's mock events carry no data, and a throw would skip the
  // listeners registered after this one.
  it("refetches on an event that names no entity", () => {
    const { conn, fireEvent } = subscribe();

    expect(() => fireEvent()).not.toThrow();
    expect(conn.sendMessagePromise).toHaveBeenCalledTimes(2);
  });
});
