import { ContextProvider, createContext } from "@lit/context";
import { LitElement } from "lit";
import { property, state } from "lit/decorators";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EntityRegistryDisplayEntry } from "../src";
import {
  EntityRegistryEntriesSubscription,
  subscribeAllEntityRegistryEntries,
  subscribeEntityRegistryEntry,
  subscribeFilteredEntityRegistryEntries,
} from "../src";
import {
  consumeEntityRegistryEntry,
  consumeFilteredEntityRegistryEntries,
} from "../src/lit";

type EntriesRecord = Record<string, EntityRegistryDisplayEntry>;

const entitiesContext = createContext<EntriesRecord | null>("entities");

const entry = (
  entityId: string,
  deviceId?: string
): EntityRegistryDisplayEntry => ({
  entity_id: entityId,
  device_id: deviceId,
  labels: [],
});

class TestDeviceCard extends LitElement {
  @property({ attribute: false }) public entityId?: string;

  @property({ attribute: false }) public deviceId?: string;

  @state()
  @consumeEntityRegistryEntry({ entityIdPath: ["entityId"] })
  public entry?: EntityRegistryDisplayEntry | null;

  @state()
  @consumeFilteredEntityRegistryEntries({
    filter: (_entityId, value, host: TestDeviceCard) =>
      value.device_id === host.deviceId,
    watch: ["deviceId"],
  })
  public deviceEntries?: EntriesRecord | null;
}
customElements.define("sdk-test-device-card", TestDeviceCard);

declare global {
  interface HTMLElementTagNameMap {
    "sdk-test-device-card": TestDeviceCard;
  }
}

const mount = <T extends HTMLElement = HTMLElement>(
  initialValue: EntriesRecord | null,
  card = document.createElement("div") as unknown as T
) => {
  const root = document.createElement("div");
  document.body.append(root);
  const provider = new ContextProvider(root, {
    context: entitiesContext,
    initialValue,
  });
  root.append(card);
  return { root, card, provider };
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("from the entities context", () => {
  it("tells loading from an entity without an entry", () => {
    const { card, provider } = mount(null);
    const callback = vi.fn();
    subscribeEntityRegistryEntry(card, { entityId: "light.kitchen", callback });
    expect(callback).toHaveBeenLastCalledWith(null);

    provider.setValue({});
    expect(callback).toHaveBeenLastCalledWith(undefined);

    const kitchen = entry("light.kitchen");
    provider.setValue({ "light.kitchen": kitchen });
    expect(callback).toHaveBeenLastCalledWith(kitchen);

    provider.setValue({
      "light.kitchen": kitchen,
      "light.hall": entry("light.hall"),
    });
    expect(callback).toHaveBeenCalledTimes(3);
  });

  it("only passes on the changes each subscription is about", () => {
    const kitchen = entry("light.kitchen", "lamp");
    const { card, provider } = mount({ "light.kitchen": kitchen });
    const several = vi.fn();
    const filtered = vi.fn();
    const all = vi.fn();
    const subscription = new EntityRegistryEntriesSubscription(card, several);
    subscription.setEntityIds(["light.kitchen", "light.hall"]);
    subscription.connect();
    subscribeFilteredEntityRegistryEntries(card, {
      filter: (_entityId, value) => value.device_id === "lamp",
      callback: filtered,
    });
    subscribeAllEntityRegistryEntries(card, { callback: all });
    expect(several).toHaveBeenLastCalledWith({ "light.kitchen": kitchen });
    expect(filtered).toHaveBeenLastCalledWith({ "light.kitchen": kitchen });
    expect(all.mock.lastCall![0].get("light.kitchen")).toBe(kitchen);

    const hall = entry("light.hall", "other");
    provider.setValue({ "light.kitchen": kitchen, "light.hall": hall });
    expect(several).toHaveBeenLastCalledWith({
      "light.kitchen": kitchen,
      "light.hall": hall,
    });
    expect(filtered).toHaveBeenCalledTimes(1);
    expect(all.mock.lastCall![1]).toEqual({
      replace: false,
      changed: new Map([["light.hall", undefined]]),
    });
  });
});

describe("Lit decorators", () => {
  it("follow the host's properties", async () => {
    const kitchen = entry("light.kitchen", "lamp");
    const hall = entry("light.hall", "other");
    const element = new TestDeviceCard();
    element.entityId = "light.kitchen";
    element.deviceId = "lamp";
    const { card } = mount(
      { "light.kitchen": kitchen, "light.hall": hall },
      element
    );
    await card.updateComplete;
    expect(card.entry).toBe(kitchen);
    expect(card.deviceEntries).toEqual({ "light.kitchen": kitchen });

    card.entityId = "light.hall";
    card.deviceId = "other";
    await card.updateComplete;
    expect(card.entry).toBe(hall);
    expect(card.deviceEntries).toEqual({ "light.hall": hall });
  });
});
