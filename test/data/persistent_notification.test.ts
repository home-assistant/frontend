import type { Connection } from "home-assistant-js-websocket";
import { describe, expect, it, vi } from "vitest";
import type {
  PersistentNotification,
  PersistentNotificationMessage,
} from "../../src/data/persistent_notification";
import { subscribeNotifications } from "../../src/data/persistent_notification";

// The connection replays the subscription after a reconnect, and core then
// sends a new "current" snapshot. The sidebar relies on that snapshot to drop
// notifications dismissed while it was disconnected.

const notification = (id: string): PersistentNotification => ({
  created_at: "2026-12-17T00:00:00+00:00",
  message: `Message ${id}`,
  notification_id: id,
  title: null,
});

const subscribe = () => {
  let send: (message: PersistentNotificationMessage) => void = () => undefined;
  const connection = {
    subscribeMessage: vi.fn((callback) => {
      send = callback;
      return Promise.resolve(() => undefined);
    }),
  } as unknown as Connection;
  const onChange = vi.fn<(notifications: PersistentNotification[]) => void>();
  subscribeNotifications(connection, onChange);
  const ids = () =>
    onChange.mock.lastCall![0].map((item) => item.notification_id);
  return {
    send: (message: PersistentNotificationMessage) => send(message),
    ids,
  };
};

describe("subscribeNotifications", () => {
  it("adds, updates and removes notifications", () => {
    const { send, ids } = subscribe();
    send({ type: "current", notifications: { a: notification("a") } });
    send({ type: "added", notifications: { b: notification("b") } });
    expect(ids()).toEqual(["a", "b"]);

    send({ type: "removed", notifications: { a: notification("a") } });
    expect(ids()).toEqual(["b"]);
  });

  it("replaces all notifications with a current snapshot", () => {
    const { send, ids } = subscribe();
    send({
      type: "current",
      notifications: { a: notification("a"), b: notification("b") },
    });

    // After a reconnect: "a" was dismissed while disconnected
    send({ type: "current", notifications: { b: notification("b") } });
    expect(ids()).toEqual(["b"]);
  });
});
