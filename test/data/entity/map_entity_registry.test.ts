import type { Connection } from "home-assistant-js-websocket";
import { describe, expect, it, vi } from "vitest";
import type { ExtEntityRegistryEntry } from "../../../src/data/entity/entity_registry";
import { subscribeMapEntityRegistry } from "../../../src/data/entity/entity_registry";

describe("subscribeMapEntityRegistry", () => {
  const entry = (entityId: string) =>
    ({ entity_id: entityId }) as ExtEntityRegistryEntry;

  it("lists the entries Core sends, without the removed ones", async () => {
    let send!: (event: Record<string, ExtEntityRegistryEntry | null>) => void;
    const subscribeMessage = vi.fn(
      async (callback: typeof send, _msg: unknown) => {
        send = callback;
        return () => undefined;
      }
    );
    const onChange = vi.fn();

    await subscribeMapEntityRegistry(
      { subscribeMessage } as unknown as Connection,
      onChange
    );
    expect(subscribeMessage.mock.calls[0][1]).toEqual({
      type: "config/entity_registry/subscribe_entries",
      domains: ["zone", "person", "device_tracker"],
    });

    send({
      "zone.home": entry("zone.home"),
      "person.ann": entry("person.ann"),
    });
    // A rename reports the old ID as null and the new one with its entry, and
    // only the changed entries are sent
    send({ "person.ann": null, "person.anna": entry("person.anna") });

    expect(onChange.mock.calls.map(([entries]) => entries)).toEqual([
      [entry("zone.home"), entry("person.ann")],
      [entry("zone.home"), entry("person.anna")],
    ]);
  });

  // A Core without the command answers with an error. The maps then use colors
  // from the entity IDs instead of waiting for entries that never come.
  it("lists no entries when Core rejects the subscription", async () => {
    const subscribeMessage = vi.fn(async () => {
      throw { code: "unknown_command" };
    });
    const onChange = vi.fn();

    await subscribeMapEntityRegistry(
      { subscribeMessage } as unknown as Connection,
      onChange
    );

    expect(onChange).toHaveBeenCalledExactlyOnceWith([]);
  });
});
