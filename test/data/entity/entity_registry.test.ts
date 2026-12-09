import type { Connection } from "home-assistant-js-websocket";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { subscribeEntityRegistryEntries } from "../../../src/data/entity/entity_registry";

// Cards follow the registry entries of the entities they show with this
// helper, instead of the whole registry. It must fetch again only when an
// update concerns one of them, under its current or former entity ID.
describe("subscribeEntityRegistryEntries", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const fakeConnection = () => {
    const eventCallbacks = new Set<(ev: unknown) => void>();
    const listeners = new Set<() => void>();
    const connection = {
      connected: true,
      sendMessagePromise: vi.fn(async (msg: { entity_ids: string[] }) =>
        Object.fromEntries(
          msg.entity_ids.map((id) => [
            id,
            id === "light.hall" ? null : { entity_id: id },
          ])
        )
      ),
      subscribeEvents: vi.fn(async (callback: (ev: unknown) => void) => {
        eventCallbacks.add(callback);
        return () => eventCallbacks.delete(callback);
      }),
      addEventListener: vi.fn((_type, listener: () => void) =>
        listeners.add(listener)
      ),
      removeEventListener: vi.fn((_type, listener: () => void) =>
        listeners.delete(listener)
      ),
    };
    return {
      connection,
      eventCallbacks,
      update: (data: { entity_id: string; old_entity_id?: string }) =>
        eventCallbacks.forEach((callback) => callback({ data })),
      reconnect: () => listeners.forEach((listener) => listener()),
    };
  };

  const subscribe = async (fake: ReturnType<typeof fakeConnection>) => {
    const onChange = vi.fn();
    const unsub = subscribeEntityRegistryEntries(
      fake.connection as unknown as Connection,
      ["light.kitchen", "light.hall"],
      onChange
    );
    await vi.advanceTimersByTimeAsync(0);
    return { onChange, unsub };
  };

  it("fetches only the given entities", async () => {
    const fake = fakeConnection();
    const { onChange } = await subscribe(fake);

    expect(fake.connection.sendMessagePromise).toHaveBeenCalledExactlyOnceWith({
      type: "config/entity_registry/get_entries",
      entity_ids: ["light.kitchen", "light.hall"],
    });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      "light.kitchen": { entity_id: "light.kitchen" },
      "light.hall": null,
    });
  });

  it("fetches again for updates of its entities only, including renames", async () => {
    const fake = fakeConnection();
    await subscribe(fake);

    fake.update({ entity_id: "light.porch" });
    fake.update({ entity_id: "light.porch_2", old_entity_id: "light.porch" });
    await vi.advanceTimersByTimeAsync(600);
    expect(fake.connection.sendMessagePromise).toHaveBeenCalledTimes(1);

    fake.update({ entity_id: "light.kitchen" });
    await vi.advanceTimersByTimeAsync(600);
    expect(fake.connection.sendMessagePromise).toHaveBeenCalledTimes(2);

    fake.update({ entity_id: "light.hallway", old_entity_id: "light.hall" });
    await vi.advanceTimersByTimeAsync(600);
    expect(fake.connection.sendMessagePromise).toHaveBeenCalledTimes(3);
  });

  it("fetches a burst of updates at its start and once after it", async () => {
    const fake = fakeConnection();
    await subscribe(fake);

    fake.update({ entity_id: "light.kitchen" });
    fake.update({ entity_id: "light.hall" });
    fake.update({ entity_id: "light.kitchen" });
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.connection.sendMessagePromise).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(600);
    expect(fake.connection.sendMessagePromise).toHaveBeenCalledTimes(3);
  });

  it("fetches again on reconnect, and reads a failed fetch as no entries", async () => {
    const fake = fakeConnection();
    const { onChange } = await subscribe(fake);
    fake.connection.sendMessagePromise.mockRejectedValueOnce(
      new Error("Invalid entity ID")
    );

    fake.reconnect();
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.connection.sendMessagePromise).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith({
      "light.kitchen": null,
      "light.hall": null,
    });

    // A fetch that failed with the connection lost waits for the reconnect
    fake.connection.connected = false;
    fake.connection.sendMessagePromise.mockRejectedValueOnce(
      new Error("Connection lost")
    );
    fake.update({ entity_id: "light.kitchen" });
    await vi.advanceTimersByTimeAsync(0);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("stops after unsubscribing, also for a fetch still running", async () => {
    const fake = fakeConnection();
    const { onChange, unsub } = await subscribe(fake);

    fake.update({ entity_id: "light.kitchen" });
    fake.update({ entity_id: "light.kitchen" });
    unsub();
    await vi.advanceTimersByTimeAsync(600);
    fake.reconnect();
    await vi.advanceTimersByTimeAsync(0);

    // The leading fetch of the burst ran, its trailing one never did
    expect(fake.connection.sendMessagePromise).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(fake.eventCallbacks.size).toBe(0);
  });
});
