/**
 * Characterization tests pinning the exact output of the power sources graph
 * card data transform. Do NOT update these snapshots to make an optimization
 * pass — see test/benchmarks/README.md.
 */
import { describe, expect, it } from "vitest";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { EnergyData, EnergySource } from "../../../../../src/data/energy";
import {
  backfillPowerStatsFromHourly,
  isBatterySource,
  isGridSource,
  isSolarSource,
} from "../../../../../src/data/energy";
import {
  generatePowerSourcesGraphData,
  getPowerLegendValues,
} from "../../../../../src/panels/lovelace/cards/energy/power-sources-graph-data";
import { createMockComputedStyle } from "../../../../fixtures/computed-style";
import { digestResult } from "../../../../fixtures/digest";
import { createMockEntityState, mockLocalize } from "../../../../fixtures/hass";
import {
  generateEnergyData,
  generateEnergyPreferences,
} from "../../../../fixtures/energy";
import { generateStatistics } from "../../../../fixtures/statistics";
import { FIXED_EPOCH_MS } from "../../../../fixtures/history-states";

const dayMs = 24 * 60 * 60 * 1000;

// The power graph reads `source.stat_rate` and looks the id up in
// `energyData.stats` expecting `mean`-style values (power rate, kW). The
// energy fixtures default to sum-style statistics, so we attach `stat_rate`
// ids and overwrite their stats with mean-style data.
const RATE_IDS = {
  grid: "sensor.grid_power",
  solar: "sensor.solar_power",
  battery: "sensor.battery_power",
};

// The card resolves these theme colors via getComputedStyle.
const computedStyles = createMockComputedStyle({
  "--energy-solar-color": "#ff9800",
  "--energy-grid-consumption-color": "#488fc2",
  "--energy-battery-out-color": "#4db6ac",
  "--primary-text-color": "#212121",
});

interface BuildOptions {
  days: number;
  period?: "5minute" | "hour" | "day";
  compare?: boolean;
  grid?: boolean;
  solar?: boolean;
  battery?: boolean;
}

const buildEnergyData = (seed: number, o: BuildOptions): EnergyData => {
  const prefs = generateEnergyPreferences({
    grid: o.grid,
    solar: o.solar,
    battery: o.battery,
    gas: false,
    water: false,
  });
  const ids: string[] = [];
  for (const source of prefs.sources) {
    if (isGridSource(source)) {
      source.stat_rate = RATE_IDS.grid;
      ids.push(RATE_IDS.grid);
    } else if (isSolarSource(source)) {
      source.stat_rate = RATE_IDS.solar;
      ids.push(RATE_IDS.solar);
    } else if (isBatterySource(source)) {
      source.stat_rate = RATE_IDS.battery;
      ids.push(RATE_IDS.battery);
    }
  }
  const base = generateEnergyData(seed, {
    days: o.days,
    period: o.period,
    compare: o.compare,
    prefs,
  });
  // mean-style stats (power rate). Allow some values to dip negative for the
  // battery/grid export path by subtracting a baseline.
  const meanStats = generateStatistics(seed + 100, {
    ids,
    period: o.period ?? "hour",
    days: o.days,
    sumStatistics: false,
  });
  return { ...base, stats: meanStats };
};

describe("generatePowerSourcesGraphData", () => {
  const baseParams = {
    localize: mockLocalize,
    formatPower: (w: number) => `${w} W`,
    states: {} as HassEntityStates,
    computedStyles,
    now: FIXED_EPOCH_MS + dayMs + 60 * 60 * 1000,
  } as const;

  it("matches snapshot for grid + solar + battery (hour)", () => {
    const energyData = buildEnergyData(1, {
      days: 1,
      period: "hour",
      grid: true,
      solar: true,
      battery: true,
    });
    expect(
      generatePowerSourcesGraphData({ ...baseParams, energyData })
    ).toMatchSnapshot();
  });

  it("keeps single sources combined when sources are separated", () => {
    const energyData = buildEnergyData(1, {
      days: 1,
      period: "hour",
      grid: true,
      solar: true,
      battery: true,
    });
    expect(
      generatePowerSourcesGraphData({
        ...baseParams,
        energyData,
        combineSources: false,
      })
    ).toEqual(generatePowerSourcesGraphData({ ...baseParams, energyData }));
  });

  it("matches snapshot for grid-only (hour)", () => {
    const energyData = buildEnergyData(2, {
      days: 1,
      period: "hour",
      grid: true,
      solar: false,
      battery: false,
    });
    expect(
      generatePowerSourcesGraphData({ ...baseParams, energyData })
    ).toMatchSnapshot();
  });

  it("matches snapshot for solar + battery, no grid (hour)", () => {
    const energyData = buildEnergyData(3, {
      days: 1,
      period: "hour",
      grid: false,
      solar: true,
      battery: true,
    });
    expect(
      generatePowerSourcesGraphData({ ...baseParams, energyData })
    ).toMatchSnapshot();
  });

  it("matches snapshot with compare period", () => {
    const energyData = buildEnergyData(4, {
      days: 1,
      period: "hour",
      compare: true,
      grid: true,
      solar: true,
      battery: true,
    });
    expect(
      generatePowerSourcesGraphData({ ...baseParams, energyData })
    ).toMatchSnapshot();
  });

  it("appends current state when showing today", () => {
    // prev start/end and now all land on the same UTC day as FIXED_EPOCH_MS
    const now = FIXED_EPOCH_MS + 12 * 60 * 60 * 1000;
    const energyData = buildEnergyData(5, {
      days: 1,
      period: "hour",
      grid: true,
      solar: true,
      battery: true,
    });
    const states: HassEntityStates = {
      [RATE_IDS.grid]: createMockEntityState(RATE_IDS.grid, "1500", {
        unit_of_measurement: "W",
      }),
      [RATE_IDS.solar]: createMockEntityState(RATE_IDS.solar, "-800", {
        unit_of_measurement: "W",
      }),
      [RATE_IDS.battery]: createMockEntityState(RATE_IDS.battery, "200", {
        unit_of_measurement: "W",
      }),
    };
    expect(
      generatePowerSourcesGraphData({
        ...baseParams,
        states,
        energyData: {
          ...energyData,
          start: new Date(now),
          end: new Date(now + 1000),
        },
        now,
      })
    ).toMatchSnapshot();
  });

  it("does not append current state when not showing today", () => {
    // prev start/end are 10 days before now -> isSameDay is false
    const now = FIXED_EPOCH_MS + dayMs;
    const energyData = buildEnergyData(6, {
      days: 1,
      period: "hour",
      grid: true,
      solar: true,
      battery: true,
    });
    const states: HassEntityStates = {
      [RATE_IDS.grid]: createMockEntityState(RATE_IDS.grid, "9999", {
        unit_of_measurement: "W",
      }),
    };
    expect(
      generatePowerSourcesGraphData({
        ...baseParams,
        states,
        energyData: {
          ...energyData,
          start: new Date(now - 10 * dayMs),
          end: new Date(now - 9 * dayMs),
        },
        now,
      })
    ).toMatchSnapshot();
  });

  it("does not append current state when multi-day range ends today", () => {
    const now = FIXED_EPOCH_MS + 12 * 60 * 60 * 1000;
    const energyData = buildEnergyData(6, {
      days: 1,
      period: "hour",
      grid: true,
      solar: false,
      battery: false,
    });
    const states: HassEntityStates = {
      [RATE_IDS.grid]: createMockEntityState(RATE_IDS.grid, "9999", {
        unit_of_measurement: "W",
      }),
    };
    const withoutNow = generatePowerSourcesGraphData({
      ...baseParams,
      states,
      energyData: {
        ...energyData,
        start: new Date(now - 6 * dayMs),
        end: new Date(now + 1000),
      },
      now,
    });
    const withoutNowGrid = withoutNow.chartData.find(
      (series) => series.id === "grid"
    )!.data as ({ value: [number, number] } | [number, number])[];
    const xs = withoutNowGrid.map((point) =>
      "value" in point ? point.value[0] : point[0]
    );
    expect(xs).not.toContain(now);
  });

  it("large multi-day 5-minute payload digest is stable", () => {
    const energyData = buildEnergyData(42, {
      days: 14,
      period: "5minute",
      compare: true,
      grid: true,
      solar: true,
      battery: true,
    });
    expect(
      digestResult(
        generatePowerSourcesGraphData({
          ...baseParams,
          energyData,
        })
      )
    ).toMatchSnapshot();
  });
});

describe("getPowerLegendValues", () => {
  const now = FIXED_EPOCH_MS + 12 * 60 * 60 * 1000;
  const format = (w: number) => `${w} W`;
  const energyData = {
    ...buildEnergyData(5, {
      days: 1,
      period: "hour",
      grid: true,
      solar: true,
      battery: true,
    }),
    start: new Date(now),
    end: new Date(now + 1000),
  };
  const power = (id: string, value: string) =>
    createMockEntityState(id, value, { unit_of_measurement: "W" });

  it("returns current power per source and usage", () => {
    const states: HassEntityStates = {
      [RATE_IDS.grid]: power(RATE_IDS.grid, "1500"),
      [RATE_IDS.solar]: power(RATE_IDS.solar, "-800"),
      [RATE_IDS.battery]: power(RATE_IDS.battery, "200"),
    };
    expect(getPowerLegendValues(energyData, states, format)).toEqual({
      grid: "1500 W",
      solar: "-800 W",
      battery: "200 W",
      usage: "900 W",
    });
  });

  it("returns nothing when no power reading is available", () => {
    expect(getPowerLegendValues(energyData, {}, format)).toEqual({});
  });
});

const HOME_RATE_ID = "sensor.home_power";

const homeSource = {
  resource: "electricity",
  type: "home",
  stat_energy_to: "sensor.home_energy",
  stat_rate: HOME_RATE_ID,
} as EnergySource;

const solarSource = {
  resource: "electricity",
  type: "production",
  stat_energy_from: "sensor.solar_energy",
  stat_rate: RATE_IDS.solar,
  config_entry_solar_forecast: null,
} as EnergySource;

interface MeanStat {
  start: number;
  end: number;
  mean: number;
}

// Power-rate stats (kW), same shape the card reads from energyData.stats.
const hourlyStats = (means: number[]): MeanStat[] =>
  means.map((mean, i) => ({
    start: FIXED_EPOCH_MS + i * 60 * 60 * 1000,
    end: FIXED_EPOCH_MS + (i + 1) * 60 * 60 * 1000,
    mean,
  }));

const buildHomeEnergyData = (
  sources: EnergySource[],
  stats: Record<string, MeanStat[]>
): EnergyData => {
  const prefs = {
    ...generateEnergyPreferences({
      grid: false,
      solar: false,
      battery: false,
      gas: false,
      water: false,
    }),
    sources: sources,
  };
  const base = generateEnergyData(7, { days: 1, period: "hour", prefs });
  return {
    ...base,
    prefs,
    start: new Date(FIXED_EPOCH_MS),
    end: new Date(FIXED_EPOCH_MS + dayMs),
    stats: stats as unknown as EnergyData["stats"],
  };
};

describe("generatePowerSourcesGraphData with a home meter", () => {
  const params = {
    localize: mockLocalize,
    formatPower: (w: number) => `${w} W`,
    states: {} as HassEntityStates,
    computedStyles,
    now: FIXED_EPOCH_MS + dayMs + 60 * 60 * 1000,
  } as const;

  // Returns the [x, y] points of the "usage" line.
  const usagePoints = (energyData: EnergyData): [number, number][] => {
    const result = generatePowerSourcesGraphData({ ...params, energyData });
    const usage = result.chartData.find((series) => series.id === "usage");
    expect(usage).toBeDefined();
    return usage!.data as [number, number][];
  };

  it("draws usage from the home sensor when no source has a power sensor", () => {
    const points = usagePoints(
      buildHomeEnergyData([homeSource], {
        [HOME_RATE_ID]: hourlyStats([2.5, 4]),
      })
    );

    expect(points).toEqual([
      [FIXED_EPOCH_MS + 30 * 60 * 1000, 2.5],
      [FIXED_EPOCH_MS + 90 * 60 * 1000, 4],
    ]);
  });

  it("prefers the home sensor over the sum of the sources", () => {
    // One home bucket covering the whole day, solar reading is different.
    const points = usagePoints(
      buildHomeEnergyData([homeSource, solarSource], {
        [HOME_RATE_ID]: [
          { start: FIXED_EPOCH_MS, end: FIXED_EPOCH_MS + dayMs, mean: 3 },
        ],
        [RATE_IDS.solar]: hourlyStats([1, 1, 1]),
      })
    );

    expect(points.length).toBeGreaterThan(0);
    for (const [, y] of points) {
      expect(y).toBe(3);
    }
  });

  it("clamps a negative home reading to zero", () => {
    const points = usagePoints(
      buildHomeEnergyData([homeSource], {
        [HOME_RATE_ID]: hourlyStats([-1]),
      })
    );

    expect(points).toEqual([[FIXED_EPOCH_MS + 30 * 60 * 1000, 0]]);
  });

  it("falls back to the sum of the sources when the home sensor has no data", () => {
    const solarStats = { [RATE_IDS.solar]: hourlyStats([1, 1, 1]) };

    const withHome = usagePoints(
      buildHomeEnergyData([homeSource, solarSource], solarStats)
    );
    const withoutHome = usagePoints(
      buildHomeEnergyData([solarSource], solarStats)
    );

    expect(withHome.length).toBeGreaterThan(0);
    expect(withHome).toEqual(withoutHome);
  });
});

describe("generatePowerSourcesGraphData with separate sources", () => {
  it("draws one series per source that sums to the combined series", () => {
    const solar2 = "sensor.solar_power_2";
    const energyData = buildHomeEnergyData(
      [
        solarSource,
        {
          resource: "electricity",
          type: "storage",
          stat_energy_from: "sensor.battery_out",
          stat_energy_to: "sensor.battery_in",
          stat_rate: RATE_IDS.battery,
          name: "Garage",
        } as EnergySource,
        { ...solarSource, stat_rate: solar2 } as EnergySource,
      ],
      {
        [RATE_IDS.solar]: hourlyStats([1, 2]),
        [solar2]: hourlyStats([0.5, 0.25]),
        [RATE_IDS.battery]: hourlyStats([-1, 1]),
      }
    );
    const params = {
      localize: mockLocalize,
      formatPower: (w: number) => `${w} W`,
      states: {} as HassEntityStates,
      computedStyles,
      energyData,
      now: FIXED_EPOCH_MS + dayMs + 60 * 60 * 1000,
    };
    const combined = generatePowerSourcesGraphData(params);
    const separate = generatePowerSourcesGraphData({
      ...params,
      combineSources: false,
    });

    expect(separate.chartData.map((series) => series.id)).toEqual([
      `solar-${RATE_IDS.solar}`,
      `solar-${solar2}`,
      "battery",
      "battery-negative",
      "usage",
      "zero-line",
    ]);
    expect(separate.legendData!.map((item) => item.id)).toEqual([
      `solar-${RATE_IDS.solar}`,
      `solar-${solar2}`,
      "battery",
      "usage",
    ]);
    const ys = (series: (typeof separate.chartData)[number]) =>
      (series.data as ({ value: number[] } | number[])[]).map(
        (p) => ("value" in p ? p.value : p)[1]
      );
    const solarSum = ys(separate.chartData[0]).map(
      (y, i) => y + ys(separate.chartData[1])[i]
    );
    expect(solarSum).toEqual(ys(combined.chartData[0]));
    expect(separate.chartData.slice(2)).toEqual(combined.chartData.slice(1));
  });
});

describe("getPowerLegendValues with a home meter", () => {
  const format = (w: number) => `${w} W`;
  const power = (id: string, value: string) =>
    createMockEntityState(id, value, { unit_of_measurement: "W" });

  const energyDataFor = (sources: EnergySource[]) =>
    buildHomeEnergyData(sources, {});

  it("shows only usage when the home meter is the only power source", () => {
    const states: HassEntityStates = {
      [HOME_RATE_ID]: power(HOME_RATE_ID, "2000"),
    };
    expect(
      getPowerLegendValues(energyDataFor([homeSource]), states, format)
    ).toEqual({ usage: "2000 W" });
  });

  it("uses the home reading for usage, not the sum of the sources", () => {
    const states: HassEntityStates = {
      [HOME_RATE_ID]: power(HOME_RATE_ID, "2000"),
      [RATE_IDS.solar]: power(RATE_IDS.solar, "-800"),
    };
    expect(
      getPowerLegendValues(
        energyDataFor([homeSource, solarSource]),
        states,
        format
      )
    ).toEqual({ solar: "-800 W", usage: "2000 W" });
  });

  it("clamps a negative home reading to zero", () => {
    const states: HassEntityStates = {
      [HOME_RATE_ID]: power(HOME_RATE_ID, "-300"),
    };
    expect(
      getPowerLegendValues(energyDataFor([homeSource]), states, format)
    ).toEqual({ usage: "0 W" });
  });

  it("returns nothing when the home sensor has no reading", () => {
    expect(
      getPowerLegendValues(energyDataFor([homeSource]), {}, format)
    ).toEqual({});
  });
});

describe("generatePowerSourcesGraphData with hourly power backfill", () => {
  it("keeps 5-minute and hourly-backfilled power series aligned without zero spikes", () => {
    const hourMs = 60 * 60 * 1000;
    const fiveMinMs = 5 * 60 * 1000;
    const gridStats = Array.from({ length: 36 }, (_, idx) => {
      const start = FIXED_EPOCH_MS + idx * fiveMinMs;
      return { start, end: start + fiveMinMs, mean: 1.5 };
    });
    const batteryHour = Array.from({ length: 3 }, (_, idx) => {
      const start = FIXED_EPOCH_MS + idx * hourMs;
      return { start, end: start + hourMs, mean: 2 };
    });
    const batteryFiveMin = Array.from({ length: 12 }, (_, idx) => {
      const start = FIXED_EPOCH_MS + 2 * hourMs + idx * fiveMinMs;
      return { start, end: start + fiveMinMs, mean: 1 };
    });

    const stats: EnergyData["stats"] = {
      [RATE_IDS.grid]: gridStats,
      [RATE_IDS.battery]: batteryFiveMin,
    };
    backfillPowerStatsFromHourly([RATE_IDS.grid, RATE_IDS.battery], stats, {
      [RATE_IDS.grid]: [],
      [RATE_IDS.battery]: batteryHour,
    });

    const energyData = buildHomeEnergyData(
      [
        {
          resource: "electricity",
          type: "meter",
          stat_energy_from: "sensor.grid_in",
          stat_energy_to: null,
          stat_cost: null,
          entity_energy_price: null,
          number_energy_price: null,
          stat_compensation: null,
          entity_energy_price_export: null,
          number_energy_price_export: null,
          cost_adjustment_day: 0,
          stat_rate: RATE_IDS.grid,
        } as EnergySource,
        {
          resource: "electricity",
          type: "storage",
          stat_energy_from: "sensor.battery_out",
          stat_energy_to: "sensor.battery_in",
          stat_rate: RATE_IDS.battery,
        } as EnergySource,
      ],
      stats as unknown as Record<string, MeanStat[]>
    );

    const result = generatePowerSourcesGraphData({
      localize: mockLocalize,
      formatPower: (w: number) => `${w} W`,
      states: {} as HassEntityStates,
      computedStyles,
      energyData,
      now: FIXED_EPOCH_MS + dayMs + hourMs,
    });

    const ys = (series: (typeof result.chartData)[number]) =>
      (series.data as ({ value: number[] } | number[])[]).map(
        (p) => ("value" in p ? p.value : p)[1]
      );
    const gridSeries = ys(result.chartData.find((s) => s.id === "grid")!);
    const batterySeries = ys(result.chartData.find((s) => s.id === "battery")!);

    expect(gridSeries).toHaveLength(36);
    expect(batterySeries).toHaveLength(36);
    expect(gridSeries.every((y) => y === 1.5)).toBe(true);
    expect(batterySeries.slice(0, 24).every((y) => y === 2)).toBe(true);
    expect(batterySeries.slice(24).every((y) => y === 1)).toBe(true);
  });
});
