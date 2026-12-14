import { describe, expect, it, vi } from "vitest";
import { subscribeMapEntityRegistry } from "../../../src/data/entity/entity_registry";
import { entry, fakeEntriesConnection } from "./registry_entries_connection";

describe("subscribeMapEntityRegistry", () => {
  it("lists the entries of zones, persons and trackers, without the removed ones", async () => {
    const { conn, subscribeMessage, send } = fakeEntriesConnection();
    const onChange = vi.fn();

    await subscribeMapEntityRegistry(conn, onChange);
    expect(subscribeMessage.mock.calls[0][1]).toEqual({
      type: "config/entity_registry/subscribe_entries",
      domains: ["zone", "person", "device_tracker"],
    });

    send({
      "zone.home": entry("zone.home"),
      "person.ann": null,
      "device_tracker.phone": entry("device_tracker.phone"),
    });

    expect(onChange).toHaveBeenCalledExactlyOnceWith([
      entry("zone.home"),
      entry("device_tracker.phone"),
    ]);
  });

  // A Core without the command answers with an error. The maps then use colors
  // from the entity IDs instead of waiting for entries that never come.
  it("lists no entries when Core rejects the subscription", async () => {
    const { conn } = fakeEntriesConnection({ code: "unknown_command" });
    const onChange = vi.fn();

    await subscribeMapEntityRegistry(conn, onChange);

    expect(onChange).toHaveBeenCalledExactlyOnceWith([]);
  });
});
