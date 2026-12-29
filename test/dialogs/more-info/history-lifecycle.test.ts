import { ContextProvider } from "@lit/context";
import { afterEach, expect, it, vi } from "vitest";
import * as contexts from "../../../src/data/context";
import { EntityStatesHub } from "../../../src/state/entity-states-hub";
import { createMockEntityState, createMockHass } from "../../fixtures/hass";
import { createMockEntityStatesStore } from "../../state/mock-entity-states-store";
import "../../../src/dialogs/more-info/ha-more-info-info";
import "../../../src/dialogs/more-info/ha-more-info-history-and-logbook";

// Run the native history lifecycle and stream logic with a fake connection.
// The chart renderers and unrelated controls are outside this test.
vi.hoisted(() =>
  Object.assign(globalThis, {
    __BUILD__: "modern",
    __VERSION__: "test",
    __BACKWARDS_COMPAT__: false,
    __SUPERVISOR__: false,
    __NAMESPACE__: "frontend",
  })
);
vi.mock("../../../src/components/chart/state-history-charts", () => ({}));
vi.mock("../../../src/components/chart/statistics-chart", () => ({}));
vi.mock("../../../src/components/ha-alert", () => ({}));
vi.mock("../../../src/dialogs/more-info/ha-more-info-logbook", () => ({}));
vi.mock("../../../src/dialogs/more-info/ha-more-info-unavailable", () => ({}));
vi.mock("../../../src/dialogs/more-info/more-info-content", () => ({}));

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { resolve, reject, promise };
};

const sensor = "sensor.study";
const light = "light.office";
const numeric = "sensor.energy";
const info = "ha-more-info-info";
const separate = "ha-more-info-history-and-logbook";

const flush = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function setup(components = ["history", "recorder", "logbook"]) {
  const states = {
    [sensor]: createMockEntityState(sensor, "on"),
    [light]: createMockEntityState(light, "on"),
    [numeric]: createMockEntityState(numeric, "10", {
      state_class: "measurement",
    }),
  };
  const host = document.createElement("div");
  const hass = createMockHass(states);
  const ready = new Set<() => void>();
  const unsub = vi.fn(async () => undefined);
  const subscribeMessage = vi.fn(async () => unsub);
  const callWS = vi.fn(
    async (_message: { type: string }): Promise<unknown> => []
  );
  const connection = {
    subscribeMessage,
    addEventListener: (_: string, fn: () => void) => ready.add(fn),
    removeEventListener: (_: string, fn: () => void) => ready.delete(fn),
  };
  Object.assign(hass, {
    connection,
    callWS,
    config: { ...hass.config, components },
  });
  new ContextProvider(host, {
    context: contexts.configContext,
    initialValue: hass,
  });
  new ContextProvider(host, {
    context: contexts.entityStatesHubContext,
    initialValue: new EntityStatesHub(createMockEntityStatesStore(states)),
  });
  new ContextProvider(host, {
    context: contexts.statesContext,
    initialValue: states,
  });
  new ContextProvider(host, {
    context: contexts.connectionContext,
    initialValue: hass,
  });
  new ContextProvider(host, {
    context: contexts.apiContext,
    initialValue: hass,
  });
  new ContextProvider(host, {
    context: contexts.internationalizationContext,
    initialValue: hass,
  });

  document.body.append(host);
  const mount = async (
    id: string,
    tag: typeof info | typeof separate = info
  ) => {
    const view = document.createElement(tag);
    view.entityId = id;
    host.append(view);
    await flush();
    return view;
  };
  return { mount, ready, subscribeMessage, unsub, callWS };
}

it("a late empty statistics result cannot start a detached stream", async () => {
  const { mount, callWS, subscribeMessage, ready } = setup();
  const pending = deferred<never[]>();
  callWS.mockReturnValueOnce(pending.promise);
  const view = await mount(numeric);
  expect(callWS).toHaveBeenCalledTimes(2);
  view.remove();
  pending.resolve([]);
  await flush();
  expect(subscribeMessage).not.toHaveBeenCalled();
  expect(ready.size).toBe(0);
});

it("late statistics metadata cannot restart a detached refresh timer", async () => {
  const { mount, callWS } = setup();
  const pending = deferred<unknown[]>();
  callWS.mockReturnValueOnce(pending.promise);
  const timer = vi.spyOn(window, "setInterval");
  const view = await mount(numeric);
  view.remove();
  pending.resolve([{ statistic_id: numeric }]);
  await flush();
  expect(timer).not.toHaveBeenCalled();
});

it("switching to a statistics sensor stops the old stream", async () => {
  const { mount, callWS, unsub, ready } = setup();
  callWS.mockResolvedValueOnce([{ statistic_id: numeric }]);
  const view = await mount(sensor);
  view.entityId = numeric;
  await flush();
  expect(unsub).toHaveBeenCalledTimes(1);
  expect(ready.size).toBe(0);
});

it("a late subscription failure cannot erase the next stream", async () => {
  const { mount, subscribeMessage, unsub, ready } = setup();
  const request = deferred<typeof unsub>();
  subscribeMessage.mockReturnValueOnce(request.promise);
  const view = await mount(sensor, separate);
  view.entityId = light;
  await flush();
  request.reject(new Error("old entity offline"));
  await flush();
  view.remove();
  await flush();
  expect(ready.size).toBe(0);
  expect(unsub).toHaveBeenCalledTimes(1);
});

it("a failed statistics request after removal is inert", async () => {
  const { mount, callWS, subscribeMessage } = setup();
  const request = deferred<unknown[]>();
  callWS.mockReturnValueOnce(request.promise);
  const view = await mount(numeric);
  view.remove();
  await flush();
  request.reject(new Error("disconnected"));
  await flush();
  expect(subscribeMessage).not.toHaveBeenCalled();
});

it("A to B to A ignores late statistics for the original A", async () => {
  const { mount, callWS, subscribeMessage, ready } = setup();
  const pending = deferred<unknown[]>();
  callWS.mockReturnValueOnce(pending.promise);
  const view = await mount(numeric);
  view.entityId = sensor;
  await flush();
  view.entityId = numeric;
  await flush();
  pending.resolve([]);
  await flush();
  expect(subscribeMessage).toHaveBeenCalledTimes(2);
  expect(ready.size).toBe(1);
});
