import { describe, expect, it, vi } from "vitest";
import type { EnergyPreferences } from "../../../../src/data/energy";
import { EnergyDashboardStrategy } from "../../../../src/panels/energy/strategies/energy-dashboard-strategy";
import type { HomeAssistant } from "../../../../src/types";
import { createMockHass } from "../../../fixtures/hass";

const collection = vi.hoisted(() => ({
  prefs: undefined as EnergyPreferences | undefined,
  subscribe: (cb: (data: { prefs?: EnergyPreferences }) => void) => {
    queueMicrotask(() => cb({ prefs: collection.prefs }));
    return vi.fn();
  },
}));

vi.mock("../../../../src/data/energy", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getEnergyDataCollection: () => collection,
}));

const hass = {
  ...createMockHass(),
  localize: (key: string) => key,
} as unknown as HomeAssistant;

const pathsFor = async (prefs: EnergyPreferences, hidden_cards?: string[]) => {
  collection.prefs = prefs;
  const config = await EnergyDashboardStrategy.generate(
    { type: "energy", hidden_cards },
    hass
  );
  return config.views.map((view) => view.path);
};

describe("EnergyDashboardStrategy", () => {
  it("adds overview when multiple resources have summary content", async () => {
    const paths = await pathsFor({
      sources: [
        {
          resource: "electricity",
          type: "production",
          stat_energy_from: "sensor.solar",
          config_entry_solar_forecast: null,
        },
        {
          resource: "water",
          type: "meter",
          stat_energy_from: "sensor.water",
          stat_rate: "sensor.water_rate",
        },
      ],
      devices: [],
      fixed_costs: [],
    });

    expect(paths).toEqual(["overview", "electricity", "water", "now"]);
  });

  it("omits overview when electricity only has devices plus one metered resource", async () => {
    const paths = await pathsFor({
      sources: [
        {
          resource: "gas",
          type: "meter",
          stat_energy_from: "sensor.gas",
        },
      ],
      devices: [
        {
          resource: "electricity",
          stat_consumption: "sensor.washer_energy",
        },
      ],
      fixed_costs: [],
    });

    expect(paths).toEqual(["electricity", "gas"]);
  });

  it("emits heat and now tabs for heat-only with a power sensor", async () => {
    const paths = await pathsFor({
      sources: [
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "sensor.heat",
          stat_rate: "sensor.heat_power",
        },
      ],
      devices: [],
      fixed_costs: [],
    });

    expect(paths).toEqual(["heat", "now"]);
  });

  it("emits the resource tab without overview for devices-only metered config", async () => {
    const paths = await pathsFor({
      sources: [],
      devices: [
        {
          resource: "water",
          stat_consumption: "sensor.water_device",
        },
      ],
      fixed_costs: [],
    });

    expect(paths).toEqual(["water"]);
  });
});
