import { ContextProvider, createContext } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EntityStatesSubscription,
  subscribeAllEntityStates,
  subscribeEntityState,
} from "../src";
import { entity, FakeHub } from "./helpers";

const statesContext = createContext<HassEntityStates>("states");
const hubContext = createContext<FakeHub>("entityStatesHub");

const mount = (initialValue: HassEntityStates) => {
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

afterEach(() => {
  document.body.innerHTML = "";
});

describe("from the states context", () => {
  it("only calls back when the subscribed entity changes", () => {
    const light = entity("light.kitchen", "on");
    const sensor = entity("sensor.power", "10");
    const { card, provider } = mount({
      "light.kitchen": light,
      "sensor.power": sensor,
    });
    const callback = vi.fn();

    const unsubscribe = subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });
    expect(callback).toHaveBeenLastCalledWith(light);

    provider.setValue({
      "light.kitchen": light,
      "sensor.power": entity("sensor.power", "11"),
    });
    expect(callback).toHaveBeenCalledTimes(1);

    const lightOff = entity("light.kitchen", "off");
    provider.setValue({ "light.kitchen": lightOff, "sensor.power": sensor });
    expect(callback).toHaveBeenLastCalledWith(lightOff);

    provider.setValue({ "sensor.power": sensor });
    expect(callback).toHaveBeenLastCalledWith(undefined);

    unsubscribe();
    provider.setValue({ "light.kitchen": light });
    expect(callback).toHaveBeenCalledTimes(3);
  });

  it("moves to a provider added closer to the host", () => {
    const { root, card, provider } = mount({
      "light.kitchen": entity("light.kitchen", "on"),
    });
    const callback = vi.fn();
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });

    const view = document.createElement("div");
    root.append(view);
    view.append(card);
    const closer = entity("light.kitchen", "off");
    const viewProvider = new ContextProvider(view, {
      context: statesContext,
      initialValue: { "light.kitchen": closer },
    });
    viewProvider.hostConnected();
    expect(callback).toHaveBeenLastCalledWith(closer);

    const callCount = callback.mock.calls.length;
    provider.setValue({ "light.kitchen": entity("light.kitchen", "on") });
    expect(callback).toHaveBeenCalledTimes(callCount);
  });

  it("reads own entity IDs only", () => {
    const light = entity("light.kitchen", "on");
    const { card } = mount({ "light.kitchen": light });
    const callback = vi.fn();
    subscribeEntityState(card, { entityId: "constructor", callback });
    expect(callback).toHaveBeenLastCalledWith(undefined);
  });

  it("gives all states as a read-only map", () => {
    const light = entity("light.kitchen", "on");
    const sensor = entity("sensor.power", "10");
    const { card, provider } = mount({
      "light.kitchen": light,
      "sensor.power": sensor,
    });

    const callback = vi.fn();
    subscribeAllEntityStates(card, { callback });
    const states = callback.mock.lastCall![0];
    expect(states.size).toBe(2);
    expect(states.get("light.kitchen")).toBe(light);
    expect(states.has("sensor.power")).toBe(true);
    expect(states.has("toString")).toBe(false);
    expect([...states.keys()]).toEqual(["light.kitchen", "sensor.power"]);
    expect([...states.values()]).toEqual([light, sensor]);
    const visited: string[] = [];
    states.forEach((_state: unknown, entityId: string) =>
      visited.push(entityId)
    );
    expect(visited).toEqual(["light.kitchen", "sensor.power"]);
    expect(new Map(states)).toEqual(
      new Map([
        ["light.kitchen", light],
        ["sensor.power", sensor],
      ])
    );

    provider.setValue({ "light.kitchen": light });
    expect(callback).toHaveBeenCalledTimes(2);
    expect(callback.mock.lastCall![0].size).toBe(1);
  });
});

describe("what changed, from the states context", () => {
  it("lists added, changed and removed entities with their previous state", () => {
    const light = entity("light.kitchen", "on");
    const sensor = entity("sensor.power", "10");
    const { card, provider } = mount({
      "light.kitchen": light,
      "sensor.power": sensor,
    });
    const callback = vi.fn();
    subscribeAllEntityStates(card, { callback });
    expect(callback.mock.lastCall![1].replace).toBe(true);

    const fan = entity("fan.office", "on");
    provider.setValue({
      "light.kitchen": entity("light.kitchen", "off"),
      "fan.office": fan,
    });
    expect(callback.mock.lastCall![1]).toEqual({
      replace: false,
      changed: new Map([
        ["light.kitchen", light],
        ["fan.office", undefined],
        ["sensor.power", sensor],
      ]),
    });

    provider.setValue(null as unknown as HassEntityStates);
    provider.setValue({ "fan.office": fan });
    expect(callback.mock.lastCall![1].replace).toBe(true);
  });

  it("compares the states once for all subscribers", () => {
    const { card, provider } = mount({
      "light.kitchen": entity("light.kitchen", "on"),
    });
    const first = vi.fn();
    const second = vi.fn();
    subscribeAllEntityStates(card, { callback: first });
    subscribeAllEntityStates(card, { callback: second });

    provider.setValue({ "light.kitchen": entity("light.kitchen", "off") });
    expect(first.mock.lastCall![1].changed).toBe(
      second.mock.lastCall![1].changed
    );
  });
});

describe("from the entity states hub", () => {
  it("is preferred over the states context", () => {
    const { root, card, provider } = mount({
      "light.kitchen": entity("light.kitchen", "stale"),
    });
    const hub = new FakeHub();
    hub.set(entity("light.kitchen", "on"));
    new ContextProvider(root, { context: hubContext, initialValue: hub });

    const callback = vi.fn();
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });
    expect(callback).toHaveBeenLastCalledWith(hub.get("light.kitchen"));

    provider.setValue({ "light.kitchen": entity("light.kitchen", "off") });
    expect(callback).toHaveBeenCalledTimes(1);

    const lightOff = entity("light.kitchen", "off");
    hub.set(lightOff);
    expect(callback).toHaveBeenLastCalledWith(lightOff);
  });

  it("passes what changed", () => {
    const { root, card } = mount({});
    const hub = new FakeHub();
    new ContextProvider(root, { context: hubContext, initialValue: hub });
    const callback = vi.fn();
    subscribeAllEntityStates(card, { callback });
    expect(callback.mock.lastCall![1].replace).toBe(true);

    const light = entity("light.kitchen", "on");
    hub.set(light);
    hub.set(entity("light.kitchen", "off"));
    expect(callback.mock.lastCall![1]).toEqual({
      replace: false,
      changed: new Map([["light.kitchen", light]]),
    });
  });

  it("skips a subscription that another callback stopped in the same update", () => {
    const { root, card } = mount({});
    const hub = new FakeHub();
    hub.ready = false;
    new ContextProvider(root, { context: hubContext, initialValue: hub });
    const second = vi.fn();
    let unsubscribeSecond: () => void = () => undefined;
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback: (state) => {
        if (state !== null) {
          unsubscribeSecond();
        }
      },
    });
    unsubscribeSecond = subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback: second,
    });

    hub.load([entity("light.kitchen", "on")]);
    expect(second).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("waits for a hub that is provided before Home Assistant connects", () => {
    const { root, card } = mount({
      "light.kitchen": entity("light.kitchen", "stale"),
    });
    const hubProvider = new ContextProvider(root, { context: hubContext });
    const callback = vi.fn();
    const allCallback = vi.fn();
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });
    subscribeAllEntityStates(card, { callback: allCallback });
    expect(callback).toHaveBeenLastCalledWith(null);
    expect(allCallback.mock.lastCall![0]).toBeNull();

    const hub = new FakeHub();
    const light = entity("light.kitchen", "on");
    hub.set(light);
    hubProvider.setValue(hub);
    expect(callback).toHaveBeenLastCalledWith(light);
    expect(allCallback.mock.lastCall![0]).toBe(hub.states);
  });

  it("falls back to the states context on a hub without all its members", () => {
    const light = entity("light.kitchen", "on");
    const { root, card } = mount({ "light.kitchen": light });
    const hub = {
      get: () => undefined,
      subscribeEntities: () => () => undefined,
    };
    new ContextProvider(root, {
      context: createContext<typeof hub>("entityStatesHub"),
      initialValue: hub,
    });
    const callback = vi.fn();
    const allCallback = vi.fn();
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });
    subscribeAllEntityStates(card, { callback: allCallback });
    expect(callback).toHaveBeenLastCalledWith(light);
    expect(allCallback.mock.lastCall![0].get("light.kitchen")).toBe(light);
  });
});

describe("when a callback throws", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("still notifies the others", () => {
    vi.useFakeTimers();
    const { card, provider } = mount({
      "light.kitchen": entity("light.kitchen", "on"),
    });
    const failing = vi.fn((state?: { state: string } | null) => {
      if (state?.state === "off") {
        throw new Error("broken card");
      }
    });
    const callback = vi.fn();
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback: failing,
    });
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });

    const off = entity("light.kitchen", "off");
    provider.setValue({ "light.kitchen": off });

    expect(failing).toHaveBeenLastCalledWith(off);
    expect(callback).toHaveBeenLastCalledWith(off);
    expect(() => vi.runAllTimers()).toThrow("broken card");
  });
});

describe("while the states load", () => {
  it("calls back with null from the states context", () => {
    const { card, provider } = mount(null as unknown as HassEntityStates);
    const callback = vi.fn();
    const allCallback = vi.fn();
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });
    subscribeAllEntityStates(card, { callback: allCallback });
    expect(callback).toHaveBeenLastCalledWith(null);
    expect(allCallback.mock.lastCall![0]).toBeNull();

    provider.setValue({ "sensor.power": entity("sensor.power", "10") });
    expect(callback).toHaveBeenLastCalledWith(undefined);
    expect(allCallback.mock.lastCall![0].size).toBe(1);
  });

  it("gives an empty list of entities once the hub has loaded", () => {
    const { root, card } = mount({});
    const hub = new FakeHub();
    hub.ready = false;
    new ContextProvider(root, { context: hubContext, initialValue: hub });
    const callback = vi.fn();
    const subscription = new EntityStatesSubscription(card, callback);
    subscription.setEntityIds([]);
    subscription.connect();
    expect(callback).toHaveBeenLastCalledWith(null);

    hub.load([]);
    expect(callback).toHaveBeenLastCalledWith({});
  });

  it("calls back with null from the entity states hub", () => {
    const { root, card } = mount({});
    const hub = new FakeHub();
    hub.ready = false;
    new ContextProvider(root, { context: hubContext, initialValue: hub });
    const callback = vi.fn();
    const allCallback = vi.fn();
    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });
    subscribeAllEntityStates(card, { callback: allCallback });
    expect(callback).toHaveBeenLastCalledWith(null);
    expect(allCallback.mock.lastCall![0]).toBeNull();

    const light = entity("light.kitchen", "on");
    hub.load([light]);
    expect(callback).toHaveBeenLastCalledWith(light);
    expect(allCallback.mock.lastCall![0]).toBe(hub.states);
  });
});

describe("without a provider", () => {
  it("calls back with null", () => {
    const card = document.createElement("div");
    document.body.append(card);
    const callback = vi.fn();
    const allCallback = vi.fn();

    subscribeEntityState(card, {
      entityId: "light.kitchen",
      callback,
    });
    subscribeAllEntityStates(card, { callback: allCallback });

    expect(callback).toHaveBeenCalledExactlyOnceWith(null);
    expect(allCallback).toHaveBeenCalledExactlyOnceWith(
      null,
      expect.objectContaining({ replace: true })
    );
  });
});
