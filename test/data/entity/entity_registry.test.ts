import type { Connection } from "home-assistant-js-websocket";
import { describe, expect, it, vi } from "vitest";
import type { ExtEntityRegistryEntry } from "../../../src/data/entity/entity_registry";
import { subscribeEntityRegistryEntries } from "../../../src/data/entity/entity_registry";

// Core sends all the requested entries first, then only the ones that
// change. Cards need the whole set each time, as a new object so Lit sees it.
describe("subscribeEntityRegistryEntries", () => {
  const entry = (entityId: string, name: string) =>
    ({ entity_id: entityId, name }) as ExtEntityRegistryEntry;

  it("merges each event into the entries it already has", async () => {
    let send!: (event: Record<string, ExtEntityRegistryEntry | null>) => void;
    const unsub = vi.fn();
    const subscribeMessage = vi.fn(
      async (callback: typeof send, _msg: unknown) => {
        send = callback;
        return unsub;
      }
    );
    const onChange = vi.fn();

    await subscribeEntityRegistryEntries(
      { subscribeMessage } as unknown as Connection,
      { entityIds: ["light.kitchen", "light.hall"] },
      onChange
    );
    expect(subscribeMessage.mock.calls[0][1]).toEqual({
      type: "config/entity_registry/subscribe_entries",
      entity_ids: ["light.kitchen", "light.hall"],
    });

    send({
      "light.kitchen": entry("light.kitchen", "Kitchen"),
      "light.hall": null,
    });
    // Only the changed entity is sent, the rest has to stay
    send({ "light.kitchen": entry("light.kitchen", "Cooking area") });
    // A rename reports the old ID as null and the new one with its entry
    send({ "light.hall": entry("light.hall", "Hall"), "light.kitchen": null });

    const [first, second, third] = onChange.mock.calls.map(([e]) => e);
    expect(first).toEqual({
      "light.kitchen": entry("light.kitchen", "Kitchen"),
      "light.hall": null,
    });
    expect(second).toEqual({
      "light.kitchen": entry("light.kitchen", "Cooking area"),
      "light.hall": null,
    });
    expect(third).toEqual({
      "light.kitchen": null,
      "light.hall": entry("light.hall", "Hall"),
    });
    expect(first).not.toBe(second);
  });

  // A Core without the command answers with an error. Cards must not wait for
  // an entry that will never come, like the calendar card's spinner.
  it("reads the entities as having no entries when Core rejects it", async () => {
    const subscribeMessage = vi.fn(async () => {
      throw { code: "unknown_command" };
    });
    const onChange = vi.fn();

    const unsub = await subscribeEntityRegistryEntries(
      { subscribeMessage } as unknown as Connection,
      { entityIds: ["light.kitchen", "light.hall"] },
      onChange
    );

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      "light.kitchen": null,
      "light.hall": null,
    });
    expect(() => unsub()).not.toThrow();
  });
});
