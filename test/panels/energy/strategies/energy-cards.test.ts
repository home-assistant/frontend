import { describe, expect, it } from "vitest";
import type {
  EnergyPreferences,
  EnergySource,
} from "../../../../src/data/energy";
import {
  applicableEnergyCardKeys,
  ENERGY_CARD_CATALOG,
  energyCardKey,
  hasEnergySource,
  hasGasDevices,
  hasHeatDevices,
  hasHeatSource,
  hasHeatPowerSource,
  hasHeatPowerDevices,
  hasGasRateSource,
  hasNowViewContent,
  hasWaterRateSource,
  isEnergyCardHidden,
  isEnergyCardVisible,
  isEnergyViewEmpty,
} from "../../../../src/panels/energy/strategies/energy-cards";

const source = (s: Partial<EnergySource> & { type: string }): EnergySource =>
  s as unknown as EnergySource;

const makePrefs = (
  prefs: Partial<EnergyPreferences> = {}
): EnergyPreferences => ({
  energy_sources: [],
  device_consumption: [],
  device_consumption_water: [],
  device_consumption_gas: [],
  device_consumption_heat: [],
  fixed_costs: [],
  ...prefs,
});

const GRID_RETURN = source({
  type: "grid",
  stat_energy_from: "sensor.grid_in",
  stat_energy_to: "sensor.grid_out",
});
const SOLAR = source({ type: "solar", stat_energy_from: "sensor.solar" });
const GAS = source({ type: "gas", stat_energy_from: "sensor.gas" });
const WATER = source({ type: "water", stat_energy_from: "sensor.water" });
const GAS_RATE = source({
  type: "gas",
  stat_energy_from: "sensor.gas",
  stat_rate: "sensor.gas_rate",
});
const WATER_RATE = source({
  type: "water",
  stat_energy_from: "sensor.water",
  stat_rate: "sensor.water_rate",
});
const GAS_DEVICE = { stat_consumption: "sensor.gas_device" };
const GAS_DEVICE_RATE = {
  stat_consumption: "sensor.gas_device",
  stat_rate: "sensor.gas_device_rate",
};

describe("energyCardKey", () => {
  it("joins the view path and card type", () => {
    expect(energyCardKey("electricity", "energy-solar-graph")).toBe(
      "electricity.energy-solar-graph"
    );
    expect(energyCardKey("now", "power-sankey")).toBe("now.power-sankey");
  });
});

describe("isEnergyCardHidden", () => {
  it("returns true only when the composite key is in the hidden list", () => {
    const hidden = ["electricity.energy-solar-graph"];
    expect(
      isEnergyCardHidden("electricity", "energy-solar-graph", hidden)
    ).toBe(true);
    // Same card type in a different view is independent.
    expect(isEnergyCardHidden("overview", "energy-solar-graph", hidden)).toBe(
      false
    );
    expect(
      isEnergyCardHidden("electricity", "energy-usage-graph", hidden)
    ).toBe(false);
  });

  it("treats undefined/empty hidden lists as nothing hidden", () => {
    expect(
      isEnergyCardHidden("electricity", "energy-solar-graph", undefined)
    ).toBe(false);
    expect(isEnergyCardHidden("electricity", "energy-solar-graph", [])).toBe(
      false
    );
  });
});

describe("catalog applicability", () => {
  it("only lists cards relevant to the configured sources", () => {
    const gasOnly = makePrefs({ energy_sources: [GAS] });
    expect(applicableEnergyCardKeys("gas", gasOnly)).toEqual([
      "gas.energy-gas-graph",
      "gas.energy-sources-table",
    ]);
    // No electricity sources -> no electricity cards apply.
    expect(applicableEnergyCardKeys("electricity", gasOnly)).toEqual([]);
  });

  it("gates the solar graph and gauges on their sources", () => {
    const solarGraph = ENERGY_CARD_CATALOG.find(
      (c) => c.key === "electricity.energy-solar-graph"
    )!;
    expect(
      solarGraph.isApplicable(makePrefs({ energy_sources: [SOLAR] }))
    ).toBe(true);
    expect(
      solarGraph.isApplicable(makePrefs({ energy_sources: [GRID_RETURN] }))
    ).toBe(false);

    const neutralityGauge = ENERGY_CARD_CATALOG.find(
      (c) => c.key === "electricity.energy-grid-neutrality-gauge"
    )!;
    // Needs grid export (return).
    expect(
      neutralityGauge.isApplicable(makePrefs({ energy_sources: [GRID_RETURN] }))
    ).toBe(true);
    expect(
      neutralityGauge.isApplicable(makePrefs({ energy_sources: [SOLAR] }))
    ).toBe(false);
  });
});

describe("isEnergyViewEmpty", () => {
  const prefs = makePrefs({ energy_sources: [WATER] });

  it("is false when no cards in the view are hidden", () => {
    expect(isEnergyViewEmpty("water", prefs, undefined)).toBe(false);
  });

  it("is false when only some applicable cards are hidden", () => {
    expect(
      isEnergyViewEmpty("water", prefs, ["water.energy-water-graph"])
    ).toBe(false);
  });

  it("is true when every applicable card is hidden", () => {
    expect(
      isEnergyViewEmpty("water", prefs, [
        "water.energy-water-graph",
        "water.energy-sources-table",
      ])
    ).toBe(true);
  });

  it("is false when the view has no applicable cards at all", () => {
    // Water source configured, but the gas view has nothing applicable.
    expect(isEnergyViewEmpty("gas", prefs, [])).toBe(false);
  });
});

describe("source predicates", () => {
  it("hasEnergySource matches grid/solar/battery sources only", () => {
    expect(hasEnergySource(makePrefs({ energy_sources: [SOLAR] }))).toBe(true);
    expect(hasEnergySource(makePrefs({ energy_sources: [GRID_RETURN] }))).toBe(
      true
    );
    expect(hasEnergySource(makePrefs({ energy_sources: [GAS, WATER] }))).toBe(
      false
    );
  });

  it("hasWaterRateSource / hasGasRateSource require a rate statistic", () => {
    expect(hasWaterRateSource(makePrefs({ energy_sources: [WATER] }))).toBe(
      false
    );
    expect(
      hasWaterRateSource(makePrefs({ energy_sources: [WATER_RATE] }))
    ).toBe(true);
    expect(hasGasRateSource(makePrefs({ energy_sources: [GAS] }))).toBe(false);
    expect(hasGasRateSource(makePrefs({ energy_sources: [GAS_RATE] }))).toBe(
      true
    );
  });

  it("hasNowViewContent is true for any live power or flow-rate content", () => {
    expect(hasNowViewContent(makePrefs({ energy_sources: [WATER] }))).toBe(
      false
    );
    expect(hasNowViewContent(makePrefs({ energy_sources: [WATER_RATE] }))).toBe(
      true
    );
    expect(hasNowViewContent(makePrefs({ energy_sources: [GAS_RATE] }))).toBe(
      true
    );
    expect(
      hasNowViewContent(
        makePrefs({
          device_consumption_water: [
            {
              stat_consumption: "sensor.water_device",
              stat_rate: "sensor.water_device_rate",
            },
          ],
        })
      )
    ).toBe(true);
    expect(
      hasNowViewContent(
        makePrefs({
          device_consumption: [
            {
              stat_consumption: "sensor.device",
              stat_rate: "sensor.device_rate",
            },
          ],
        })
      )
    ).toBe(true);
    expect(
      hasNowViewContent(
        makePrefs({
          energy_sources: [
            source({
              type: "solar",
              stat_energy_from: "sensor.solar",
              stat_rate: "sensor.solar_power",
            }),
          ],
        })
      )
    ).toBe(true);
  });
});

describe("isEnergyCardVisible", () => {
  const solarPrefs = makePrefs({ energy_sources: [SOLAR] });

  it("is true when the card applies and is not hidden", () => {
    expect(
      isEnergyCardVisible(
        "electricity",
        "energy-solar-graph",
        solarPrefs,
        undefined
      )
    ).toBe(true);
  });

  it("is false when the card applies but is hidden", () => {
    expect(
      isEnergyCardVisible("electricity", "energy-solar-graph", solarPrefs, [
        "electricity.energy-solar-graph",
      ])
    ).toBe(false);
  });

  it("is false when the card does not apply to the preferences", () => {
    // No solar source -> the solar graph never applies, hidden or not.
    expect(
      isEnergyCardVisible(
        "electricity",
        "energy-solar-graph",
        makePrefs({ energy_sources: [GRID_RETURN] }),
        undefined
      )
    ).toBe(false);
  });

  it("is false for a card type that is not in the catalog for the view", () => {
    expect(
      isEnergyCardVisible("gas", "energy-solar-graph", solarPrefs, undefined)
    ).toBe(false);
  });

  it("equals isApplicable && !hidden for every catalog entry", () => {
    // A config that exercises every source type, so many cards apply.
    const richPrefs = makePrefs({
      energy_sources: [GRID_RETURN, SOLAR, GAS, WATER],
    });
    for (const card of ENERGY_CARD_CATALOG) {
      const cardType = card.key.slice(card.view.length + 1);
      expect(
        isEnergyCardVisible(card.view, cardType, richPrefs, undefined)
      ).toBe(card.isApplicable(richPrefs));
      // Hiding the card's own key always wins.
      expect(
        isEnergyCardVisible(card.view, cardType, richPrefs, [card.key])
      ).toBe(false);
    }
  });
});

describe("gas devices", () => {
  it("hasGasDevices is true only with gas devices", () => {
    expect(hasGasDevices(makePrefs())).toBe(false);
    expect(
      hasGasDevices(makePrefs({ device_consumption_gas: [GAS_DEVICE] }))
    ).toBe(true);
  });

  it("shows the gas sankey with gas devices only", () => {
    const prefs = makePrefs({ device_consumption_gas: [GAS_DEVICE] });
    expect(isEnergyCardVisible("gas", "gas-sankey", prefs, undefined)).toBe(
      true
    );
    expect(
      isEnergyCardVisible("gas", "gas-sankey", makePrefs(), undefined)
    ).toBe(false);
    expect(
      isEnergyCardVisible("gas", "gas-sankey", prefs, ["gas.gas-sankey"])
    ).toBe(false);
    expect(applicableEnergyCardKeys("gas", prefs)).toContain("gas.gas-sankey");
  });

  it("does not show the gas sankey for a gas source without devices", () => {
    expect(
      isEnergyCardVisible(
        "gas",
        "gas-sankey",
        makePrefs({ energy_sources: [GAS] }),
        undefined
      )
    ).toBe(false);
  });

  it("shows the overview gas graph with gas devices only", () => {
    expect(
      isEnergyCardVisible(
        "overview",
        "energy-gas-graph",
        makePrefs({ device_consumption_gas: [GAS_DEVICE] }),
        undefined
      )
    ).toBe(true);
  });

  it("shows gas-flow-sankey in the now view only with a device rate", () => {
    const withRate = makePrefs({ device_consumption_gas: [GAS_DEVICE_RATE] });
    const noRate = makePrefs({ device_consumption_gas: [GAS_DEVICE] });
    expect(
      isEnergyCardVisible("now", "gas-flow-sankey", withRate, undefined)
    ).toBe(true);
    expect(
      isEnergyCardVisible("now", "gas-flow-sankey", noRate, undefined)
    ).toBe(false);
  });

  it("hasNowViewContent is true for a gas device with a rate", () => {
    expect(
      hasNowViewContent(
        makePrefs({ device_consumption_gas: [GAS_DEVICE_RATE] })
      )
    ).toBe(true);
  });
});

describe("heat sources", () => {
  it("provides independent heat cards without adding electricity content", () => {
    const prefs = makePrefs({
      energy_sources: [{ type: "heat", stat_energy_from: "sensor.heat" }],
    });
    expect(hasHeatSource(prefs)).toBe(true);
    expect(hasEnergySource(prefs)).toBe(false);
    expect(applicableEnergyCardKeys("electricity", prefs)).toEqual([]);
    expect(applicableEnergyCardKeys("heat", prefs)).toEqual([
      "heat.energy-heat-graph",
      "heat.energy-sources-table",
    ]);
    expect(applicableEnergyCardKeys("overview", prefs)).toEqual([
      "overview.energy-sources-table",
      "overview.energy-heat-graph",
    ]);
    expect(
      isEnergyViewEmpty("heat", prefs, [
        "heat.energy-heat-graph",
        "heat.energy-sources-table",
      ])
    ).toBe(true);
    expect(
      isEnergyCardVisible("overview", "energy-heat-graph", prefs, [
        "heat.energy-heat-graph",
      ])
    ).toBe(true);
  });

  it("shows the heat device cards with heat devices only", () => {
    const prefs = makePrefs({
      device_consumption_heat: [
        {
          stat_consumption: "sensor.heat_device",
          stat_rate: "sensor.heat_device_power",
        },
      ],
    });
    expect(hasHeatDevices(prefs)).toBe(true);
    expect(hasHeatDevices(makePrefs())).toBe(false);
    expect(applicableEnergyCardKeys("heat", prefs)).toEqual([
      "heat.heat-devices-detail-graph",
      "heat.heat-devices-graph",
      "heat.heat-sankey",
    ]);
    expect(hasNowViewContent(prefs)).toBe(true);
  });
  it("only offers Now for heat sources with a power sensor", () => {
    const consumption = makePrefs({
      energy_sources: [{ type: "heat", stat_energy_from: "sensor.heat" }],
    });
    const power = makePrefs({
      energy_sources: [
        {
          type: "heat",
          stat_energy_from: "sensor.heat",
          stat_rate: "sensor.heat_power",
        },
      ],
    });
    expect(hasHeatPowerSource(consumption)).toBe(false);
    expect(hasNowViewContent(consumption)).toBe(false);
    expect(hasHeatPowerSource(power)).toBe(true);
    expect(hasNowViewContent(power)).toBe(true);
    expect(applicableEnergyCardKeys("now", power)).toEqual([]);
  });

  it("shows and hides the heat power flow independently of consumption cards", () => {
    const prefs = makePrefs({
      device_consumption_heat: [
        {
          stat_consumption: "sensor.radiator",
          stat_rate: "sensor.radiator_power",
        },
      ],
    });
    expect(hasHeatPowerDevices(prefs)).toBe(true);
    expect(applicableEnergyCardKeys("now", prefs)).toEqual([
      "now.heat-power-sankey",
    ]);
    expect(
      isEnergyCardVisible("now", "heat-power-sankey", prefs, [
        "heat.heat-sankey",
      ])
    ).toBe(true);
    expect(isEnergyViewEmpty("now", prefs, ["now.heat-power-sankey"])).toBe(
      true
    );
    const consumptionOnly = makePrefs({
      device_consumption_heat: [{ stat_consumption: "sensor.radiator" }],
    });
    expect(hasHeatPowerDevices(consumptionOnly)).toBe(false);
    expect(hasNowViewContent(consumptionOnly)).toBe(false);
    expect(applicableEnergyCardKeys("now", consumptionOnly)).toEqual([]);
  });
});
