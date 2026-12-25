import { ContextProvider } from "@lit/context";
import type { HassEntityState } from "@home-assistant/frontend-sdk";
import {
  subscribeAllEntityStates,
  subscribeEntityRegistryEntry,
  subscribeEntityState,
} from "@home-assistant/frontend-sdk";
import { describe, expect, it, vi } from "vitest";
import {
  entitiesContext,
  entityStatesHubContext,
  statesContext,
} from "../../../src/data/context";
import { EntityStatesHub } from "../../../src/state/entity-states-hub";
import { createMockEntityStatesStore } from "../../state/mock-entity-states-store";

const makeState = (entityId: string, state: string) =>
  ({ entity_id: entityId, state }) as HassEntityState;

const createCard = () => {
  const root = document.createElement("div");
  const card = document.createElement("div");
  root.append(card);
  return { root, card };
};

// Custom elements bundle @home-assistant/frontend-sdk, so the contexts the
// frontend provides must keep working with it.
describe("@home-assistant/frontend-sdk contract", () => {
  it("reads the states context", () => {
    const { root, card } = createCard();
    const state = makeState("light.kitchen", "on");
    new ContextProvider(root, {
      context: statesContext,
      initialValue: { "light.kitchen": state },
    });

    const callback = vi.fn();
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });
    expect(callback).toHaveBeenCalledWith(state);
  });

  it("reads the entities context", () => {
    const { root, card } = createCard();
    const entry = { entity_id: "light.kitchen", labels: [], platform: "hue" };
    new ContextProvider(root, {
      context: entitiesContext,
      initialValue: { "light.kitchen": entry },
    });

    const callback = vi.fn();
    subscribeEntityRegistryEntry(card, { entityId: "light.kitchen", callback });
    expect(callback).toHaveBeenCalledWith(entry);
  });

  it("reads the entity states hub", () => {
    const kitchen = makeState("light.kitchen", "on");
    const store = createMockEntityStatesStore({ "light.kitchen": kitchen });
    const { root, card } = createCard();
    new ContextProvider(root, {
      context: entityStatesHubContext,
      initialValue: new EntityStatesHub(store),
    });

    const callback = vi.fn();
    const allCallback = vi.fn();
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });
    subscribeAllEntityStates(card, { callback: allCallback });
    expect(callback).toHaveBeenCalledExactlyOnceWith(kitchen);
    expect(allCallback).toHaveBeenCalledExactlyOnceWith(
      store.states,
      expect.objectContaining({ replace: true })
    );

    store.set(makeState("light.hallway", "on"));
    expect(callback).toHaveBeenCalledTimes(1);
    expect(allCallback).toHaveBeenCalledTimes(2);
    expect([...allCallback.mock.lastCall![1].changed.keys()]).toEqual([
      "light.hallway",
    ]);

    const off = makeState("light.kitchen", "off");
    store.set(off);
    expect(callback).toHaveBeenLastCalledWith(off);
    expect(allCallback.mock.lastCall![0].get("light.kitchen")).toBe(off);
  });
});
