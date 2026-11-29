import { ContextProvider } from "@lit/context";
import { LitElement } from "lit";
import { customElement } from "lit/decorators";
import { afterEach, assert, it, vi } from "vitest";
import {
  apiContext,
  configContext,
  connectionContext,
  entitiesContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../src/data/context";
import { EMPTY_PREFERENCES } from "../../src/data/energy";
import type { EnergyData } from "../../src/data/energy";
import { EnergyCollectionController } from "../../src/data/energy-collection-controller";
import type { Statistics } from "../../src/data/recorder";
import type { HomeAssistant } from "../../src/types";
import { createMockHass } from "../fixtures/hass";

@customElement("test-energy-collection-controller-host")
class TestEnergyCollectionHost extends LitElement {
  public data?: EnergyData;

  public controller = new EnergyCollectionController(this, {
    config: () => ({}),
    onData: (data) => {
      this.data = data;
    },
  });
}

declare global {
  interface HTMLElementTagNameMap {
    "test-energy-collection-controller-host": TestEnergyCollectionHost;
  }
}

afterEach(() => {
  document
    .querySelectorAll(".energy-controller-test")
    .forEach((el) => el.remove());
});

it("refreshes on temperature unit changes without relabeling cached or stale data", async () => {
  const hass = createMockHass();
  const celsius = {
    ...hass.config,
    unit_system: { ...hass.config.unit_system, temperature: "°C" },
  };
  const fahrenheit = {
    ...celsius,
    unit_system: { ...celsius.unit_system, temperature: "°F" },
  };
  const pending: {
    unit: string;
    resolve: (stats: Statistics) => void;
  }[] = [];
  const callWS = vi.fn(async (msg: Record<string, unknown>) => {
    switch (msg.type) {
      case "energy/get_prefs":
        return {
          ...EMPTY_PREFERENCES,
          temperature_sensors_electricity: [{ entity_id: "sensor.outdoor" }],
        };
      case "energy/info":
        return { cost_sensors: {}, solar_forecast_domains: [] };
      case "recorder/get_statistics_metadata":
        return [];
      case "recorder/statistics_during_period":
        return new Promise<Statistics>((resolve) => {
          pending.push({
            unit: (msg.units as { temperature: string }).temperature,
            resolve,
          });
        });
    }
    throw new Error(`unexpected ${msg.type}`);
  });
  const connection = {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    connected: true,
  } as unknown as HomeAssistant["connection"];
  const context = {
    ...hass,
    config: celsius,
    callWS: callWS as HomeAssistant["callWS"],
    connection,
    panelUrl: "",
  };
  const container = document.createElement("div");
  container.className = "energy-controller-test";
  new ContextProvider(container, {
    context: apiContext,
    initialValue: context,
  });
  new ContextProvider(container, {
    context: connectionContext,
    initialValue: context,
  });
  new ContextProvider(container, { context: uiContext, initialValue: context });
  new ContextProvider(container, {
    context: entitiesContext,
    initialValue: context.entities,
  });
  new ContextProvider(container, {
    context: statesContext,
    initialValue: context.states,
  });
  new ContextProvider(container, {
    context: internationalizationContext,
    initialValue: context,
  });
  const provider = new ContextProvider(container, {
    context: configContext,
    initialValue: context,
  });
  const host = document.createElement("test-energy-collection-controller-host");
  container.append(host);
  document.body.append(container);

  const result = (mean: number): Statistics => ({
    "sensor.outdoor": [{ start: 0, end: 3600_000, mean }],
  });
  await vi.waitFor(() => assert.lengthOf(pending, 1));
  assert.equal(pending[0].unit, "°C");
  pending[0].resolve(result(10));
  await vi.waitFor(() => assert.equal(host.data?.temperatureUnit, "°C"));
  const original = host.data;

  provider.setValue({ ...context, config: fahrenheit });
  await vi.waitFor(() => assert.lengthOf(pending, 2));
  assert.equal(pending[1].unit, "°F");
  assert.strictEqual(host.data, original);
  assert.equal(host.data?.temperatureStats?.["sensor.outdoor"][0].mean, 10);
  provider.setValue({ ...context, config: { ...fahrenheit } });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.lengthOf(pending, 2);

  provider.setValue({ ...context, config: celsius });
  await vi.waitFor(() => assert.lengthOf(pending, 3));
  assert.equal(pending[2].unit, "°C");
  pending[1].resolve(result(50));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.strictEqual(host.data, original);
  pending[2].resolve(result(11));
  await vi.waitFor(() =>
    assert.equal(host.data?.temperatureStats?.["sensor.outdoor"][0].mean, 11)
  );
  assert.equal(host.data?.temperatureUnit, "°C");

  provider.setValue({ ...context, config: fahrenheit });
  await vi.waitFor(() => assert.lengthOf(pending, 4));
  pending[3].resolve(result(52));
  await vi.waitFor(() => assert.equal(host.data?.temperatureUnit, "°F"));
  assert.equal(host.data?.temperatureStats?.["sensor.outdoor"][0].mean, 52);
});
