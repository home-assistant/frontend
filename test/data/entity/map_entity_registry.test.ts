import type { Connection } from "home-assistant-js-websocket";
import { describe, expect, it, vi } from "vitest";
import { subscribeMapEntityRegistry } from "../../../src/data/entity/entity_registry";

// Maps only need zones, persons and trackers, so any other registry change
// should not refetch the list.
describe("subscribeMapEntityRegistry", () => {
  it("refetches only when a zone, person or tracker changes", () => {
    let fireEvent: (entityId: string) => void = () => undefined;
    const conn = {
      sendMessagePromise: vi.fn(async () => []),
      subscribeEvents: vi.fn(
        async (cb: (ev: { data: { entity_id: string } }) => void) => {
          fireEvent = (entityId) => cb({ data: { entity_id: entityId } });
          return () => undefined;
        }
      ),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as Connection;

    subscribeMapEntityRegistry(conn, () => undefined);
    expect(conn.sendMessagePromise).toHaveBeenCalledExactlyOnceWith({
      type: "config/entity_registry/list",
      include: { domains: ["zone", "person", "device_tracker"] },
    });

    fireEvent("light.kitchen");
    expect(conn.sendMessagePromise).toHaveBeenCalledTimes(1);

    fireEvent("device_tracker.phone");
    expect(conn.sendMessagePromise).toHaveBeenCalledTimes(2);
  });
});
