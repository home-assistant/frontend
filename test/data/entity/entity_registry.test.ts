import { describe, expect, it, vi } from "vitest";
import { subscribeEntityRegistryEntries } from "../../../src/data/entity/entity_registry";
import { entry, fakeEntriesConnection } from "./registry_entries_connection";

// Core sends all the requested entries first, then only the ones that
// change. Cards need the whole set each time, as a new object so Lit sees it.
describe("subscribeEntityRegistryEntries", () => {
  it("merges each event into the entries it already has", async () => {
    const { conn, subscribeMessage, send } = fakeEntriesConnection();
    const onChange = vi.fn();

    await subscribeEntityRegistryEntries(
      conn,
      { entity_ids: ["light.kitchen", "light.hall"] },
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

  // After a reconnect Core sends the current entries again, but it does not say
  // which ones were removed while the connection was down.
  it("forgets the entries when the connection comes back", async () => {
    const {
      conn,
      unsubscribe,
      addEventListener,
      removeEventListener,
      send,
      fireReady,
    } = fakeEntriesConnection();
    const onChange = vi.fn();

    const unsub = await subscribeEntityRegistryEntries(
      conn,
      { domains: ["person"] },
      onChange
    );
    send({
      "person.ann": entry("person.ann"),
      "person.bob": entry("person.bob"),
    });
    fireReady();
    // Nothing is reported until the entries of the new subscription arrive
    expect(onChange).toHaveBeenCalledTimes(1);
    send({ "person.ann": entry("person.ann") });

    expect(onChange).toHaveBeenLastCalledWith({
      "person.ann": entry("person.ann"),
    });

    unsub();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(removeEventListener).toHaveBeenCalledExactlyOnceWith(
      "ready",
      addEventListener.mock.calls[0][1]
    );
  });

  // A Core without the command answers with an error. Cards must not wait for
  // an entry that will never come, like the calendar card's spinner.
  it("reads the entities as having no entries when Core rejects it", async () => {
    const { conn, addEventListener, removeEventListener } =
      fakeEntriesConnection({ code: "unknown_command" });
    const onChange = vi.fn();

    const unsub = await subscribeEntityRegistryEntries(
      conn,
      { entity_ids: ["light.kitchen", "light.hall"] },
      onChange
    );

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      "light.kitchen": null,
      "light.hall": null,
    });
    expect(removeEventListener).toHaveBeenCalledExactlyOnceWith(
      "ready",
      addEventListener.mock.calls[0][1]
    );
    expect(() => unsub()).not.toThrow();
  });
});
