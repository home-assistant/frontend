import { describe, expect, it } from "vitest";
import type {
  DeviceConsumptionEnergyPreference,
  EnergyPreferences,
  EnergySource,
} from "../../../../src/data/energy";
import {
  applicableEnergyCardKeys,
  ENERGY_CARD_CATALOG,
  energyCardKey,
  hasEnergySource,
  hasNowViewContent,
  hasResourceDevices,
  hasResourceRateSource,
  hasResourceSources,
  isEnergyCardHidden,
  isEnergyCardVisible,
  isEnergyViewEmpty,
} from "../../../../src/panels/energy/strategies/energy-cards";
import { METERED_RESOURCES } from "../../../../src/data/energy-resources";

const source = (s: Partial<EnergySource> & { type: string }): EnergySource =>
  s as unknown as EnergySource;

const makePrefs = (
  prefs: Partial<EnergyPreferences> = {}
): EnergyPreferences => ({
  sources: [],
  devices: [],
  fixed_costs: [],
  ...prefs,
});

const GRID_RETURN = source({
  resource: "electricity",
  type: "meter",
  stat_energy_from: "sensor.grid_in",
  stat_energy_to: "sensor.grid_out",
});
const SOLAR = source({
  resource: "electricity",
  type: "production",
  stat_energy_from: "sensor.solar",
});
const GAS = source({
  resource: "gas",
  type: "meter",
  stat_energy_from: "sensor.gas",
});
const WATER = source({
  resource: "water",
  type: "meter",
  stat_energy_from: "sensor.water",
});
const GAS_RATE = source({
  resource: "gas",
  type: "meter",
  stat_energy_from: "sensor.gas",
  stat_rate: "sensor.gas_rate",
});
const WATER_RATE = source({
  resource: "water",
  type: "meter",
  stat_energy_from: "sensor.water",
  stat_rate: "sensor.water_rate",
});
const GAS_DEVICE: DeviceConsumptionEnergyPreference = {
  resource: "gas",
  stat_consumption: "sensor.gas_device",
};
const GAS_DEVICE_RATE: DeviceConsumptionEnergyPreference = {
  resource: "gas",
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
    const gasOnly = makePrefs({ sources: [GAS] });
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
    expect(solarGraph.isApplicable(makePrefs({ sources: [SOLAR] }))).toBe(true);
    expect(solarGraph.isApplicable(makePrefs({ sources: [GRID_RETURN] }))).toBe(
      false
    );

    const neutralityGauge = ENERGY_CARD_CATALOG.find(
      (c) => c.key === "electricity.energy-grid-neutrality-gauge"
    )!;
    // Needs grid export (return).
    expect(
      neutralityGauge.isApplicable(makePrefs({ sources: [GRID_RETURN] }))
    ).toBe(true);
    expect(neutralityGauge.isApplicable(makePrefs({ sources: [SOLAR] }))).toBe(
      false
    );
  });
});

describe("isEnergyViewEmpty", () => {
  const prefs = makePrefs({ sources: [WATER] });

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
    expect(hasEnergySource(makePrefs({ sources: [SOLAR] }))).toBe(true);
    expect(hasEnergySource(makePrefs({ sources: [GRID_RETURN] }))).toBe(true);
    expect(hasEnergySource(makePrefs({ sources: [GAS, WATER] }))).toBe(false);
  });

  it("hasResourceRateSource requires a rate statistic of the resource", () => {
    expect(
      hasResourceRateSource(makePrefs({ sources: [WATER] }), "water")
    ).toBe(false);
    expect(
      hasResourceRateSource(makePrefs({ sources: [WATER_RATE] }), "water")
    ).toBe(true);
    expect(
      hasResourceRateSource(makePrefs({ sources: [WATER_RATE] }), "gas")
    ).toBe(false);
    expect(hasResourceRateSource(makePrefs({ sources: [GAS] }), "gas")).toBe(
      false
    );
    expect(
      hasResourceRateSource(makePrefs({ sources: [GAS_RATE] }), "gas")
    ).toBe(true);
  });

  it("hasNowViewContent is true for any live power or flow-rate content", () => {
    expect(hasNowViewContent(makePrefs({ sources: [WATER] }))).toBe(false);
    expect(hasNowViewContent(makePrefs({ sources: [WATER_RATE] }))).toBe(true);
    expect(hasNowViewContent(makePrefs({ sources: [GAS_RATE] }))).toBe(true);
    expect(
      hasNowViewContent(
        makePrefs({
          devices: [
            {
              resource: "water",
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
          devices: [
            {
              resource: "electricity",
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
          sources: [
            source({
              resource: "electricity",
              type: "production",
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
  const solarPrefs = makePrefs({ sources: [SOLAR] });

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
        makePrefs({ sources: [GRID_RETURN] }),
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
      sources: [GRID_RETURN, SOLAR, GAS, WATER],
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
  it("hasResourceDevices is true only with devices of the resource", () => {
    expect(hasResourceDevices(makePrefs(), "gas")).toBe(false);
    expect(
      hasResourceDevices(makePrefs({ devices: [GAS_DEVICE] }), "gas")
    ).toBe(true);
    expect(
      hasResourceDevices(makePrefs({ devices: [GAS_DEVICE] }), "water")
    ).toBe(false);
  });

  it("shows the gas sankey with gas devices only", () => {
    const prefs = makePrefs({ devices: [GAS_DEVICE] });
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
        makePrefs({ sources: [GAS] }),
        undefined
      )
    ).toBe(false);
  });

  it("shows the overview gas graph with gas devices only", () => {
    expect(
      isEnergyCardVisible(
        "overview",
        "energy-gas-graph",
        makePrefs({ devices: [GAS_DEVICE] }),
        undefined
      )
    ).toBe(true);
  });

  it("shows gas-flow-sankey in the now view only with a device rate", () => {
    const withRate = makePrefs({ devices: [GAS_DEVICE_RATE] });
    const noRate = makePrefs({ devices: [GAS_DEVICE] });
    expect(
      isEnergyCardVisible("now", "gas-flow-sankey", withRate, undefined)
    ).toBe(true);
    expect(
      isEnergyCardVisible("now", "gas-flow-sankey", noRate, undefined)
    ).toBe(false);
  });

  it("hasNowViewContent is true for a gas device with a rate", () => {
    expect(hasNowViewContent(makePrefs({ devices: [GAS_DEVICE_RATE] }))).toBe(
      true
    );
  });
});

describe("heat sources", () => {
  it("provides independent heat cards without adding electricity content", () => {
    const prefs = makePrefs({
      sources: [
        { resource: "heat", type: "meter", stat_energy_from: "sensor.heat" },
      ],
    });
    expect(hasResourceSources(prefs, "heat")).toBe(true);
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
      devices: [
        {
          resource: "heat",
          stat_consumption: "sensor.heat_device",
          stat_rate: "sensor.heat_device_power",
        },
      ],
    });
    expect(hasResourceDevices(prefs, "heat")).toBe(true);
    expect(hasResourceDevices(makePrefs(), "heat")).toBe(false);
    expect(applicableEnergyCardKeys("heat", prefs)).toEqual([
      "heat.heat-devices-detail-graph",
      "heat.heat-devices-graph",
      "heat.heat-sankey",
    ]);
    expect(hasNowViewContent(prefs)).toBe(true);
    expect(applicableEnergyCardKeys("now", prefs)).toEqual([
      "now.heat-flow-sankey",
    ]);
    expect(
      isEnergyCardVisible("now", "heat-flow-sankey", prefs, [
        "heat.heat-sankey",
      ])
    ).toBe(true);
    expect(isEnergyViewEmpty("now", prefs, ["now.heat-flow-sankey"])).toBe(
      true
    );

    const consumptionOnly = makePrefs({
      devices: [{ resource: "heat", stat_consumption: "sensor.heat_device" }],
    });
    expect(hasNowViewContent(consumptionOnly)).toBe(false);
    expect(applicableEnergyCardKeys("now", consumptionOnly)).toEqual([]);
  });

  it("only offers Now for heat sources with a power sensor", () => {
    const consumption = makePrefs({
      sources: [
        { resource: "heat", type: "meter", stat_energy_from: "sensor.heat" },
      ],
    });
    const power = makePrefs({
      sources: [
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "sensor.heat",
          stat_rate: "sensor.heat_power",
        },
      ],
    });
    expect(hasNowViewContent(consumption)).toBe(false);
    expect(hasNowViewContent(power)).toBe(true);
    expect(applicableEnergyCardKeys("now", power)).toEqual([]);
  });
});

describe("catalog generated from the metered resources", () => {
  it("lists the cards of every metered resource with their saved keys", () => {
    for (const { key } of METERED_RESOURCES) {
      expect(
        ENERGY_CARD_CATALOG.filter((card) => card.view === key).map(
          (card) => card.key
        )
      ).toEqual([
        `${key}.energy-${key}-graph`,
        `${key}.energy-sources-table`,
        `${key}.${key}-devices-detail-graph`,
        `${key}.${key}-devices-graph`,
        `${key}.${key}-sankey`,
      ]);
      expect(
        ENERGY_CARD_CATALOG.some(
          (card) => card.key === `overview.energy-${key}-graph`
        )
      ).toBe(true);
    }
  });

  it("lists a Now view flow sankey for every resource with a rate unit class", () => {
    const nowKeys = ENERGY_CARD_CATALOG.filter(
      (card) => card.view === "now"
    ).map((card) => card.key);
    for (const resource of METERED_RESOURCES) {
      expect(nowKeys.includes(`now.${resource.key}-flow-sankey`)).toBe(
        !!resource.rateUnitClass
      );
    }
    expect(nowKeys).toContain("now.gas-flow-sankey");
    expect(nowKeys).toContain("now.water-flow-sankey");
    expect(nowKeys).toContain("now.heat-flow-sankey");
  });

  it("gates each overview row on sources or devices of its resource", () => {
    const waterDevices = makePrefs({
      devices: [{ resource: "water", stat_consumption: "sensor.water_device" }],
    });
    expect(applicableEnergyCardKeys("overview", waterDevices)).toEqual([
      "overview.energy-water-graph",
    ]);
    expect(applicableEnergyCardKeys("water", waterDevices)).toEqual([
      "water.water-devices-detail-graph",
      "water.water-devices-graph",
      "water.water-sankey",
    ]);
  });
});
