/**
 * Characterization tests pinning the exact output of the solar energy graph
 * card data transform. Do NOT update these snapshots to make an optimization
 * pass — see test/benchmarks/README.md.
 */
import { describe, expect, it } from "vitest";
import { generateEnergySolarGraphData } from "../../../../../src/panels/lovelace/cards/energy/energy-solar-graph-data";
import type {
  EnergyPreferences,
  EnergySolarForecasts,
  SolarSourceTypeEnergyPreference,
} from "../../../../../src/data/energy";
import { createMockComputedStyle } from "../../../../fixtures/computed-style";
import { digestResult } from "../../../../fixtures/digest";
import { createMockHass } from "../../../../fixtures/hass";
import { generateEnergyData } from "../../../../fixtures/energy";
import { FIXED_EPOCH_MS } from "../../../../fixtures/history-states";

const dayMs = 24 * 60 * 60 * 1000;

const computedStyles = createMockComputedStyle({
  "--energy-solar-color": "#ff9800",
  "--primary-text-color": "#212121",
});

const { localize, states, formatEntityName } = createMockHass();
const baseParams = { localize, states, formatEntityName, darkMode: false };

const now = new Date(FIXED_EPOCH_MS + dayMs);

/** Prefs with one or two solar sources, optionally with forecast entries. */
const solarPrefs = (opts: {
  sources?: number;
  forecast?: boolean;
}): EnergyPreferences => {
  const { sources = 1, forecast = false } = opts;
  const energySources: SolarSourceTypeEnergyPreference[] = [];
  for (let i = 0; i < sources; i++) {
    energySources.push({
      resource: "electricity",
      type: "production",
      stat_energy_from:
        i === 0 ? "sensor.solar_production" : `sensor.solar_production_${i}`,
      config_entry_solar_forecast: forecast ? [`entry_${i}`] : null,
      ...(i > 0 ? { name: `Roof ${i}` } : {}),
    } as SolarSourceTypeEnergyPreference);
  }
  return {
    sources: energySources,
    devices: [],
    fixed_costs: [],
  };
};

/** Deterministic forecast payload aligned to the data window. */
const buildForecasts = (
  count: number,
  stepMs: number,
  entries: string[]
): EnergySolarForecasts => {
  const result: EnergySolarForecasts = {};
  entries.forEach((entry, e) => {
    const wh: Record<string, number> = {};
    for (let i = 0; i < count; i++) {
      const t = new Date(FIXED_EPOCH_MS + i * stepMs);
      wh[t.toISOString()] = ((i * 137 + e * 311 + 17) % 5000) + 1;
    }
    result[entry] = { wh_hours: wh };
  });
  return result;
};

describe("generateEnergySolarGraphData", () => {
  it("returns a placeholder dataset and zero total for no solar sources", () => {
    const energyData = generateEnergyData(1, {
      days: 1,
      period: "hour",
      prefs: {
        sources: [],
        devices: [],
        fixed_costs: [],
      },
    });
    const result = generateEnergySolarGraphData({
      ...baseParams,
      energyData,
      forecasts: undefined,
      computedStyles,
      now,
    });
    expect(result.total).toBe(0);
    expect(result).toMatchSnapshot();
  });

  it("matches snapshot for a single solar source, hourly, no compare", () => {
    const energyData = generateEnergyData(2, {
      days: 2,
      period: "hour",
      prefs: solarPrefs({ sources: 1 }),
    });
    expect(
      generateEnergySolarGraphData({
        ...baseParams,
        energyData,
        forecasts: undefined,
        computedStyles,
        now,
      })
    ).toMatchSnapshot();
  });

  it("matches snapshot for two solar sources with compare", () => {
    const energyData = generateEnergyData(3, {
      days: 2,
      period: "hour",
      compare: true,
      prefs: solarPrefs({ sources: 2 }),
    });
    const result = generateEnergySolarGraphData({
      ...baseParams,
      energyData,
      forecasts: undefined,
      computedStyles,
      now,
    });
    // compare statistics produce `compare-` prefixed datasets
    expect(
      result.chartData.some((d) => String(d.id).startsWith("compare-"))
    ).toBe(true);
    expect(result).toMatchSnapshot();
  });

  it("matches snapshot for the daily period", () => {
    const energyData = generateEnergyData(4, {
      days: 40,
      period: "day",
      prefs: solarPrefs({ sources: 1 }),
    });
    expect(
      generateEnergySolarGraphData({
        ...baseParams,
        energyData,
        forecasts: undefined,
        computedStyles,
        now,
      })
    ).toMatchSnapshot();
  });

  it("matches snapshot with hourly forecast data (sub-daily centering)", () => {
    const energyData = generateEnergyData(5, {
      days: 2,
      period: "hour",
      prefs: solarPrefs({ sources: 1, forecast: true }),
    });
    const forecasts = buildForecasts(2 * 24, 60 * 60 * 1000, ["entry_0"]);
    const result = generateEnergySolarGraphData({
      ...baseParams,
      energyData,
      forecasts,
      computedStyles,
      now,
    });
    expect(
      result.chartData.some((d) => String(d.id).startsWith("forecast-"))
    ).toBe(true);
    expect(result).toMatchSnapshot();
  });

  it("matches snapshot with daily-period forecast data (no centering)", () => {
    const energyData = generateEnergyData(6, {
      days: 40,
      period: "day",
      prefs: solarPrefs({ sources: 2, forecast: true }),
    });
    const forecasts = buildForecasts(40 * 24, 60 * 60 * 1000, [
      "entry_0",
      "entry_1",
    ]);
    expect(
      generateEnergySolarGraphData({
        ...baseParams,
        energyData,
        forecasts,
        computedStyles,
        now: new Date(FIXED_EPOCH_MS + 40 * dayMs),
      })
    ).toMatchSnapshot();
  });

  it("large 5-minute payload digest is stable", () => {
    const energyData = generateEnergyData(42, {
      days: 31,
      period: "5minute",
      compare: true,
      prefs: solarPrefs({ sources: 2 }),
    });
    expect(
      digestResult(
        generateEnergySolarGraphData({
          ...baseParams,
          energyData,
          forecasts: undefined,
          computedStyles,
          now: new Date(FIXED_EPOCH_MS + 31 * dayMs),
        })
      )
    ).toMatchSnapshot();
  });

  it("combines all sources into one series and one forecast", () => {
    const HOUR = 60 * 60 * 1000;
    const prefs = solarPrefs({ sources: 2, forecast: true });
    for (const source of prefs.sources as SolarSourceTypeEnergyPreference[]) {
      source.config_entry_solar_forecast = ["entry_0"];
    }
    const energyData = generateEnergyData(8, {
      days: 2,
      period: "hour",
      compare: true,
      prefs,
    });
    const params = {
      ...baseParams,
      energyData,
      forecasts: buildForecasts(2 * 24, HOUR, ["entry_0"]),
      computedStyles,
      now,
    };
    const separate = generateEnergySolarGraphData(params);
    const combined = generateEnergySolarGraphData({
      ...params,
      combineSources: true,
    });
    const sumBars = (series: (typeof combined.chartData)[number]) =>
      (series.data as any[]).reduce(
        (sum, item) => sum + Number(item?.value?.[1] ?? item?.[1]),
        0
      );

    expect(combined.chartData.map((d) => d.id)).toEqual([
      "compare-solar",
      "solar",
      "forecast-solar",
    ]);
    const [compareBars, bars, forecast] = combined.chartData;
    expect(bars.name).toBe(
      localize("ui.panel.lovelace.cards.energy.energy_solar_graph.production", {
        name: localize(
          "ui.panel.lovelace.cards.energy.energy_distribution.solar"
        ),
      })
    );
    expect(sumBars(bars)).toBeCloseTo(combined.total);
    expect(combined.total).toBe(separate.total);
    expect(sumBars(compareBars)).toBeCloseTo(
      separate.chartData
        .filter((d) => String(d.id).startsWith("compare-"))
        .reduce((sum, d) => sum + sumBars(d), 0)
    );
    // Both sources share one forecast entry, which must not be counted twice.
    expect(forecast.data).toEqual(
      separate.chartData.find(
        (d) => d.id === "forecast-sensor.solar_production"
      )!.data
    );
  });

  // Regression test for #52938: a lone statistics bucket must be zero-filled
  // across the day so ECharts keeps the configured axis range, while forecast
  // line series stay untouched by the bar-bucket fill.
  it("zero-fills bars around a single bucket without touching forecast lines", () => {
    const HOUR = 60 * 60 * 1000;
    const base = generateEnergyData(7, {
      days: 1,
      period: "hour",
      prefs: solarPrefs({ sources: 1, forecast: true }),
    });
    const startMs = base.start.getTime();
    const energyData = {
      ...base,
      stats: Object.fromEntries(
        Object.entries(base.stats).map(([id, rows]) => [
          id,
          rows.filter((row) => row.start === startMs + 10 * HOUR),
        ])
      ),
    };
    const forecasts = buildForecasts(24, HOUR, ["entry_0"]);
    const result = generateEnergySolarGraphData({
      ...baseParams,
      energyData,
      forecasts,
      computedStyles,
      now,
    });

    const bars = result.chartData.find(
      (d) => d.id === "sensor.solar_production"
    )!;
    const xs = bars.data!.map((item: any) =>
      Number(item?.value?.[0] ?? item?.[0])
    );
    expect(xs).toHaveLength(24);
    const sorted = [...xs].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i] - sorted[i - 1]).toBe(HOUR);
    }

    const forecast = result.chartData.find((d) =>
      String(d.id).startsWith("forecast-")
    )!;
    expect(forecast.data).toHaveLength(24);
    // Forecast points are centered with the nominal half-period offset.
    for (const [index, item] of (forecast.data as any[]).entries()) {
      expect(Number(item?.value?.[0] ?? item?.[0])).toBe(
        startMs + index * HOUR + HOUR / 2
      );
    }
  });

  it.each([
    { interval: 1, reversed: false },
    { interval: 1, reversed: true },
    { interval: 2, reversed: false },
    { interval: 2, reversed: true },
  ])(
    "aligns daylight-only and $interval-hour forecasts (reversed: $reversed)",
    ({ interval, reversed }) => {
      const HOUR = dayMs / 24;
      const prefs = solarPrefs({ sources: 2, forecast: true });
      if (reversed) {
        prefs.sources.reverse();
      }
      const energyData = generateEnergyData(7, {
        days: 2,
        period: "hour",
        prefs,
      });
      const continuous: Record<string, number> = {};
      const daylight: Record<string, number> = {};
      const times: number[] = [];
      for (let hour = 0; hour < 48; hour++) {
        const time = energyData.start.getTime() + hour * HOUR;
        const date = new Date(time).toISOString();
        const sunny = hour % 24 >= 8 && hour % 24 < 16;
        if (hour % interval === 0) {
          continuous[date] = sunny ? 1000 : 0;
        }
        if (sunny) {
          daylight[date] = 2000;
        }
        if (sunny || hour % interval === 0) {
          times.push(time + HOUR / 2);
        }
      }

      const { chartData } = generateEnergySolarGraphData({
        ...baseParams,
        energyData,
        forecasts: {
          entry_0: { wh_hours: continuous },
          entry_1: { wh_hours: daylight },
        },
        computedStyles,
        now,
      });
      const lines = chartData.filter((series) => series.stack === "forecast");
      const [first, second] = lines.map(
        (series) => series.data as [number, number][]
      );
      expect(first.map(([time]) => time)).toEqual(times);
      expect(second.map(([time]) => time)).toEqual(times);
      const totals = [first, second].map((points) =>
        points.reduce((sum, [, value]) => sum + value, 0)
      );
      expect(totals).toEqual(
        reversed ? [32, 16 / interval] : [16 / interval, 32]
      );
      first.forEach(([time, value], index) => {
        const hour = new Date(time).getUTCHours();
        const stack = value + second[index][1];
        if (hour < 8 || hour >= 16) {
          expect(stack).toBe(0);
        } else if (hour === 12) {
          expect(stack).toBe(3);
        }
      });
    }
  );

  it("orders forecast points by time regardless of payload order", () => {
    const HOUR = 60 * 60 * 1000;
    const energyData = generateEnergyData(7, {
      days: 1,
      period: "hour",
      prefs: solarPrefs({ sources: 1, forecast: true }),
    });
    const startMs = energyData.start.getTime();
    const wh: Record<string, number> = {};
    for (const hour of [8, 9, 10, 15, 7, 16]) {
      wh[new Date(startMs + hour * HOUR).toISOString()] = hour * 100;
    }
    const result = generateEnergySolarGraphData({
      ...baseParams,
      energyData,
      forecasts: { entry_0: { wh_hours: wh } },
      computedStyles,
      now,
    });

    const forecast = result.chartData.find((d) =>
      String(d.id).startsWith("forecast-")
    )!;
    expect(
      (forecast.data as any[]).map((item) => Number(item[0]) - startMs)
    ).toEqual([7, 8, 9, 10, 15, 16].map((hour) => hour * HOUR + HOUR / 2));
  });
});
