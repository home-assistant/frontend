import type { HassConfig } from "home-assistant-js-websocket";
import { assert, describe, it } from "vitest";
import type {
  EnergyInfo,
  EnergyPreferences,
  EnergySource,
} from "../../src/data/energy";
import {
  EMPTY_PREFERENCES,
  emptyMeterEnergyPreference,
  getEnergyStatisticsBatches,
  getResourceUnit,
  getResourceUnitClass,
  getSourceKind,
  hasCombinableEnergySources,
} from "../../src/data/energy";
import {
  getResourceDevices,
  getResourceSources,
  getResourceUsageStatIds,
  setResourceDevices,
} from "../../src/data/energy-resources";
import type { StatisticsMetaData } from "../../src/data/recorder";
import { StatisticMeanType } from "../../src/data/recorder";

const meter = (
  type: "gas" | "water" | "heat",
  statId: string
): EnergySource => ({
  ...emptyMeterEnergyPreference(type),
  stat_energy_from: statId,
});

const metadata = (
  units: Record<string, [unitClass: string, unit: string]>
): Record<string, StatisticsMetaData> =>
  Object.fromEntries(
    Object.entries(units).map(([id, [unitClass, unit]]) => [
      id,
      {
        statistic_id: id,
        source: "recorder",
        has_sum: true,
        mean_type: StatisticMeanType.NONE,
        unit_class: unitClass,
        statistics_unit_of_measurement: unit,
      },
    ])
  );

const METRIC = { unit_system: { length: "km" } } as HassConfig;
const IMPERIAL = { unit_system: { length: "mi" } } as HassConfig;

const INFO: EnergyInfo = {
  cost_sensors: {},
  fixed_cost_sensors: {},
  solar_forecast_domains: [],
};

const PREFS: EnergyPreferences = {
  ...EMPTY_PREFERENCES,
  sources: [
    {
      resource: "electricity",
      type: "meter",
      stat_energy_from: "sensor.grid_in",
      stat_energy_to: "sensor.grid_out",
      stat_cost: null,
      stat_compensation: null,
      entity_energy_price: null,
      number_energy_price: null,
      entity_energy_price_export: null,
      number_energy_price_export: null,
    },
    meter("gas", "sensor.gas"),
    meter("water", "sensor.water"),
    meter("heat", "sensor.heat"),
  ],
  devices: [
    { resource: "electricity", stat_consumption: "sensor.washer" },
    { resource: "gas", stat_consumption: "sensor.stove" },
    { resource: "water", stat_consumption: "sensor.shower" },
  ],
};

describe("energy resources", () => {
  it("tells sources of the same type apart by their resource", () => {
    assert.deepEqual(PREFS.sources.map(getSourceKind), [
      "grid",
      "gas",
      "water",
      "heat",
    ]);
    assert.isFalse(hasCombinableEnergySources(PREFS));
    assert.isTrue(
      hasCombinableEnergySources({
        ...PREFS,
        sources: [...PREFS.sources, meter("gas", "sensor.gas_2")],
      })
    );
  });

  it("collects the sources, devices and usage statistics of a resource", () => {
    assert.deepEqual(
      getResourceSources(PREFS, "gas").map((source) => source.stat_energy_from),
      ["sensor.gas"]
    );
    assert.deepEqual(
      getResourceDevices(PREFS, "water").map(
        (device) => device.stat_consumption
      ),
      ["sensor.shower"]
    );
    assert.deepEqual(getResourceUsageStatIds(PREFS, "electricity"), [
      "sensor.grid_in",
      "sensor.grid_out",
      "sensor.washer",
    ]);
  });

  it("replaces only the devices of one resource, in their places", () => {
    const prefs = setResourceDevices(PREFS, "gas", [
      { resource: "gas", stat_consumption: "sensor.boiler" },
    ]);
    assert.deepEqual(
      prefs.devices.map((device) => device.stat_consumption),
      ["sensor.washer", "sensor.boiler", "sensor.shower"]
    );
  });
});

describe("getResourceUnitClass", () => {
  const meta = metadata({
    "sensor.gas": ["energy", "kWh"],
    "sensor.stove": ["energy", "kWh"],
  });

  it("is the unit class of the configured meters", () => {
    assert.equal(getResourceUnitClass("gas", PREFS, meta), "energy");
  });

  it("leaves out the meter being edited", () => {
    const prefs = { ...PREFS, devices: [] };
    assert.isUndefined(
      getResourceUnitClass("gas", prefs, meta, {
        statId: "sensor.gas",
        from: "source",
      })
    );
  });
});

describe("getResourceUnit", () => {
  it("shows electricity in kWh, whatever its meters use", () => {
    const meta = metadata({ "sensor.grid_in": ["energy", "Wh"] });
    assert.equal(
      getResourceUnit("electricity", {}, METRIC, PREFS, meta),
      "kWh"
    );
  });

  it("uses the unit all meters of a resource share", () => {
    const meta = metadata({
      "sensor.water": ["volume", "m³"],
      "sensor.shower": ["volume", "m³"],
      "sensor.gas": ["energy", "GJ"],
      "sensor.stove": ["energy", "GJ"],
      "sensor.heat": ["energy", "GJ"],
    });
    assert.equal(getResourceUnit("water", {}, METRIC, PREFS, meta), "m³");
    assert.equal(getResourceUnit("gas", {}, METRIC, PREFS, meta), "GJ");
    // Heat is always shown in kWh
    assert.equal(getResourceUnit("heat", {}, METRIC, PREFS, meta), "kWh");
  });

  it("falls back to the default unit of the unit system", () => {
    const meta = metadata({
      "sensor.water": ["volume", "m³"],
      "sensor.shower": ["volume", "L"],
    });
    assert.equal(getResourceUnit("water", {}, METRIC, PREFS, meta), "L");
    assert.equal(getResourceUnit("water", {}, IMPERIAL, PREFS, meta), "gal");
    assert.equal(getResourceUnit("gas", {}, IMPERIAL, PREFS, {}), "ft³");
  });

  it("keeps the default unit for a meter another resource shows too", () => {
    const prefs: EnergyPreferences = {
      ...EMPTY_PREFERENCES,
      sources: [meter("gas", "sensor.shared"), meter("heat", "sensor.shared")],
    };
    const meta = metadata({ "sensor.shared": ["energy", "GJ"] });
    assert.equal(getResourceUnit("gas", {}, METRIC, prefs, meta), "kWh");
    assert.equal(getResourceUnit("heat", {}, METRIC, prefs, meta), "kWh");
  });

  it("uses one unit for a volume meter gas and water share", () => {
    const prefs: EnergyPreferences = {
      ...EMPTY_PREFERENCES,
      sources: [meter("gas", "sensor.shared"), meter("water", "sensor.shared")],
    };
    const meta = metadata({ "sensor.shared": ["volume", "L"] });
    const units = Object.fromEntries(
      (["gas", "water"] as const).map((resource) => [
        resource,
        getResourceUnit(resource, {}, METRIC, prefs, meta),
      ])
    );
    assert.deepEqual(units, { gas: "m³", water: "m³" });
    assert.equal(getResourceUnit("water", {}, IMPERIAL, prefs, meta), "ft³");
    assert.lengthOf(getEnergyStatisticsBatches(prefs, INFO, units), 1);
  });
});

describe("getEnergyStatisticsBatches", () => {
  const batches = (units: Record<string, string>) =>
    getEnergyStatisticsBatches(PREFS, INFO, units).map((batch) => ({
      units: batch.units,
      statIds: [...batch.statIds].sort(),
    }));

  it("fetches resources with compatible units together", () => {
    assert.deepEqual(
      batches({ electricity: "kWh", gas: "m³", water: "m³", heat: "kWh" }),
      [
        {
          units: { energy: "kWh", volume: "m³" },
          statIds: [
            "sensor.gas",
            "sensor.grid_in",
            "sensor.grid_out",
            "sensor.heat",
            "sensor.shower",
            "sensor.stove",
            "sensor.washer",
            "sensor.water",
          ],
        },
      ]
    );
  });

  it("fetches resources that convert a unit class differently apart", () => {
    assert.deepEqual(
      batches({ electricity: "kWh", gas: "GJ", water: "L", heat: "kWh" }),
      [
        {
          units: { energy: "kWh", volume: "L" },
          statIds: [
            "sensor.grid_in",
            "sensor.grid_out",
            "sensor.heat",
            "sensor.shower",
            "sensor.washer",
            "sensor.water",
          ],
        },
        {
          units: { energy: "GJ" },
          statIds: ["sensor.gas", "sensor.stove"],
        },
      ]
    );
  });
});
