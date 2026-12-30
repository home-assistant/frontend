import { ContextProvider, createContext } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EntityStatesSubscription, EntityStateSubscription } from "../src";
import { entity } from "./helpers";

const statesContext = createContext<HassEntityStates>("states");

const mount = (initialValue: HassEntityStates) => {
  const root = document.createElement("div");
  const card = document.createElement("div");
  root.append(card);
  document.body.append(root);
  const provider = new ContextProvider(root, {
    context: statesContext,
    initialValue,
  });
  return { card, provider };
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("EntityStateSubscription", () => {
  it("follows the entity ID while connected", () => {
    const kitchen = entity("light.kitchen", "on");
    const hall = entity("light.hall", "off");
    const { card, provider } = mount({
      "light.kitchen": kitchen,
      "light.hall": hall,
    });
    const callback = vi.fn();
    const subscription = new EntityStateSubscription(card, callback);

    subscription.setEntityId("light.kitchen");
    expect(callback).not.toHaveBeenCalled();
    subscription.connect();
    expect(callback).toHaveBeenLastCalledWith(kitchen);

    subscription.setEntityId("light.hall");
    expect(callback).toHaveBeenLastCalledWith(hall);
    subscription.setEntityId("light.hall");
    expect(callback).toHaveBeenCalledTimes(2);

    const kitchenOff = entity("light.kitchen", "off");
    provider.setValue({ "light.kitchen": kitchenOff, "light.hall": hall });
    expect(callback).toHaveBeenCalledTimes(2);

    subscription.disconnect();
    const hallOn = entity("light.hall", "on");
    provider.setValue({ "light.kitchen": kitchenOff, "light.hall": hallOn });
    expect(callback).toHaveBeenCalledTimes(2);

    subscription.connect();
    expect(callback).toHaveBeenLastCalledWith(hallOn);

    subscription.setEntityId(undefined);
    expect(callback).toHaveBeenLastCalledWith(undefined);
    provider.setValue({ "light.hall": hall });
    expect(callback).toHaveBeenCalledTimes(4);
  });
});

describe("EntityStatesSubscription", () => {
  it("subscribes again when the array of IDs changes in place", () => {
    const kitchen = entity("light.kitchen", "on");
    const hall = entity("light.hall", "off");
    const { card } = mount({ "light.kitchen": kitchen, "light.hall": hall });
    const callback = vi.fn();
    const subscription = new EntityStatesSubscription(card, callback);
    const entityIds = ["light.kitchen"];

    subscription.setEntityIds(entityIds);
    subscription.connect();
    expect(callback).toHaveBeenLastCalledWith({ "light.kitchen": kitchen });

    entityIds.push("light.hall");
    subscription.setEntityIds(entityIds);
    expect(callback).toHaveBeenLastCalledWith({
      "light.kitchen": kitchen,
      "light.hall": hall,
    });
  });
});
