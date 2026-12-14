import type { Connection } from "home-assistant-js-websocket";
import { vi } from "vitest";
import type { ExtEntityRegistryEntry } from "../../../src/data/entity/entity_registry";

type EntriesEvent = Record<string, ExtEntityRegistryEntry | null>;

export const entry = (entityId: string, name?: string) =>
  ({ entity_id: entityId, name }) as ExtEntityRegistryEntry;

// A connection for the `subscribe_entries` helpers. The test sends the events
// of the subscription, or has Core reject it with `rejectWith`, and can fire
// the connection's `ready` event, which comes after a reconnect.
export const fakeEntriesConnection = (rejectWith?: unknown) => {
  let sendEvent!: (event: EntriesEvent) => void;
  let onReady!: () => void;
  const unsubscribe = vi.fn();
  const subscribeMessage = vi.fn(
    async (callback: typeof sendEvent, _msg: unknown) => {
      if (rejectWith !== undefined) {
        throw rejectWith;
      }
      sendEvent = callback;
      return unsubscribe;
    }
  );
  const addEventListener = vi.fn((_type: string, callback: () => void) => {
    onReady = callback;
  });
  const removeEventListener = vi.fn();
  return {
    conn: {
      subscribeMessage,
      addEventListener,
      removeEventListener,
    } as unknown as Connection,
    subscribeMessage,
    unsubscribe,
    addEventListener,
    removeEventListener,
    send: (event: EntriesEvent) => sendEvent(event),
    fireReady: () => onReady(),
  };
};
