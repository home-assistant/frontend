import { ContextProvider, createContext } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { LitElement } from "lit";
import { property, state } from "lit/decorators";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HassEntityState } from "../src";
import { subscribeFilteredEntityStates } from "../src";
import { consumeFilteredEntityStates } from "../src/lit";
import { entity, FakeHub } from "./helpers";

const statesContext = createContext<HassEntityStates>("states");
const hubContext = createContext<FakeHub>("entityStatesHub");

const entityIds = (card: TestDomainCard) => Object.keys(card.entities ?? {});

const isOn = (_entityId: string, stateObj: HassEntityState) =>
  stateObj.state === "on";

const mountHub = () => {
  const root = document.createElement("div");
  const card = document.createElement("div");
  root.append(card);
  document.body.append(root);
  const hub = new FakeHub();
  new ContextProvider(root, { context: hubContext, initialValue: hub });
  return { root, card, hub };
};

const mountStates = (initialValue: HassEntityStates) => {
  const root = document.createElement("div");
  const card = document.createElement("div");
  root.append(card);
  document.body.append(root);
  const provider = new ContextProvider(root, {
    context: statesContext,
    initialValue,
  });
  return { root, card, provider };
};

class TestDomainCard extends LitElement {
  @property({ attribute: false }) public open = true;

  @property({ attribute: false }) public domain = "light";

  @state()
  @consumeFilteredEntityStates({
    filter: (entityId, _stateObj, host: TestDomainCard) =>
      entityId.startsWith(`${host.domain}.`),
    when: (host: TestDomainCard) => host.open,
    watch: ["open", "domain"],
  })
  public entities?: Record<string, HassEntityState> | null;
}
customElements.define("sdk-test-domain-card", TestDomainCard);

declare global {
  interface HTMLElementTagNameMap {
    "sdk-test-domain-card": TestDomainCard;
  }
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("subscribeFilteredEntityStates", () => {
  it("filters only the changed entities of the hub", () => {
    const { card, hub } = mountHub();
    const kitchen = entity("light.kitchen", "on");
    hub.load([kitchen, entity("light.hall", "off")]);
    const filter = vi.fn(isOn);
    const callback = vi.fn();

    subscribeFilteredEntityStates(card, { filter, callback });
    expect(filter).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenLastCalledWith({ "light.kitchen": kitchen });
    const matches = callback.mock.lastCall![0];

    filter.mockClear();
    hub.set(entity("sensor.power", "10"));
    expect(filter).toHaveBeenCalledExactlyOnceWith(
      "sensor.power",
      hub.get("sensor.power")
    );
    expect(callback).toHaveBeenCalledTimes(1);

    const hall = entity("light.hall", "on");
    hub.set(hall);
    expect(callback).toHaveBeenLastCalledWith({
      "light.kitchen": kitchen,
      "light.hall": hall,
    });
    expect(matches).toEqual({ "light.kitchen": kitchen });

    hub.set(entity("light.kitchen", "off"));
    expect(callback).toHaveBeenLastCalledWith({ "light.hall": hall });
  });

  it("follows the states context and keeps the record for other changes", () => {
    const kitchen = entity("light.kitchen", "on");
    const { card, provider } = mountStates({ "light.kitchen": kitchen });
    const callback = vi.fn();
    subscribeFilteredEntityStates(card, { filter: isOn, callback });
    expect(callback).toHaveBeenLastCalledWith({ "light.kitchen": kitchen });

    provider.setValue({
      "light.kitchen": kitchen,
      "light.hall": entity("light.hall", "off"),
    });
    expect(callback).toHaveBeenCalledTimes(1);

    provider.setValue({ "light.hall": entity("light.hall", "off") });
    expect(callback).toHaveBeenLastCalledWith({});

    provider.setValue(null as unknown as HassEntityStates);
    expect(callback).toHaveBeenLastCalledWith(null);
  });

  it("filters all entities again after the filter threw", () => {
    vi.useFakeTimers();
    const kitchen = entity("light.kitchen", "on");
    const { card, provider } = mountStates({ "light.kitchen": kitchen });
    let broken = false;
    const callback = vi.fn();
    const other = vi.fn();
    subscribeFilteredEntityStates(card, {
      filter: (entityId, stateObj) => {
        if (broken) {
          throw new Error("broken filter");
        }
        return isOn(entityId, stateObj);
      },
      callback,
    });
    subscribeFilteredEntityStates(card, { filter: isOn, callback: other });

    broken = true;
    const hall = entity("light.hall", "on");
    provider.setValue({ "light.kitchen": kitchen, "light.hall": hall });
    expect(other).toHaveBeenLastCalledWith({
      "light.kitchen": kitchen,
      "light.hall": hall,
    });
    expect(() => vi.runAllTimers()).toThrow("broken filter");

    broken = false;
    const office = entity("light.office", "off");
    provider.setValue({
      "light.kitchen": kitchen,
      "light.hall": hall,
      "light.office": office,
    });
    expect(callback).toHaveBeenLastCalledWith({
      "light.kitchen": kitchen,
      "light.hall": hall,
    });
  });
});

describe("consumeFilteredEntityStates", () => {
  it("follows watched properties, pauses while when is false and keeps the record", async () => {
    const { root, hub } = mountHub();
    hub.load([entity("light.kitchen", "on"), entity("fan.office", "on")]);
    const card = document.createElement("sdk-test-domain-card");
    root.append(card);
    await card.updateComplete;
    expect(entityIds(card)).toEqual(["light.kitchen"]);

    const lights = card.entities;
    hub.set(entity("fan.office", "off"));
    expect(card.entities).toBe(lights);

    card.domain = "fan";
    await card.updateComplete;
    expect(entityIds(card)).toEqual(["fan.office"]);

    const subscribe = vi.spyOn(hub, "subscribe");
    card.open = false;
    await card.updateComplete;
    hub.set(entity("fan.bedroom", "on"));
    await card.updateComplete;
    expect(entityIds(card)).toEqual(["fan.office"]);

    card.domain = "light";
    card.open = true;
    await card.updateComplete;
    expect(entityIds(card)).toEqual(["light.kitchen"]);
    expect(subscribe).toHaveBeenCalledOnce();

    const resumed = card.entities;
    card.open = false;
    await card.updateComplete;
    card.open = true;
    await card.updateComplete;
    expect(card.entities).toBe(resumed);
  });
});
