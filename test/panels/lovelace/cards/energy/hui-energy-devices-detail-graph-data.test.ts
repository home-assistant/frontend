/**
 * Characterization tests pinning the exact output of the energy
 * devices-detail graph data transform. Do NOT update these snapshots to make
 * an optimization pass — see test/benchmarks/README.md.
 */
import type { CallbackDataParams } from "echarts/types/dist/shared";
import { assert, describe, expect, it } from "vitest";
import type {
  DeviceConsumptionEnergyPreference,
  EnergyPreferences,
} from "../../../../../src/data/energy";
import { isGridSource } from "../../../../../src/data/energy";
import type { EnergyDevicesDetailGraphCardConfig } from "../../../../../src/panels/lovelace/cards/types";
import {
  generateEnergyDevicesDetailGraphData,
  getDeviceZoomOptions,
  limitTooltipParams,
} from "../../../../../src/panels/lovelace/cards/energy/energy-devices-detail-graph-data";
import { createMockComputedStyle } from "../../../../fixtures/computed-style";
import { digestResult } from "../../../../fixtures/digest";
import { createMockHass } from "../../../../fixtures/hass";
import {
  generateEnergyData,
  generateEnergyPreferences,
} from "../../../../fixtures/energy";

const computedStyles = createMockComputedStyle({
  "--history-unknown-color": "#888888",
});

const { localize, locale, states, formatEntityName } = createMockHass();

// Fixed `now` (end fallback) and `untrackedOrder` (untracked dataset id
// suffix, `untracked-<order>`) for deterministic output. In the live card
// these come from `endOfToday()` and `Date.now()` respectively.
const now = new Date("2024-02-01T00:00:00Z");
const untrackedOrder = now.getTime();

// Devices referencing real energy-source stat ids so they appear in
// generateEnergyData's stats. `included_in_stat` exercises the childMap path.
const buildPrefs = (withChildren: boolean): EnergyPreferences => {
  const prefs = generateEnergyPreferences();
  const devices: DeviceConsumptionEnergyPreference[] = [
    {
      resource: "electricity",
      stat_consumption: "sensor.grid_consumption",
      name: "Grid device",
    },
    {
      resource: "electricity",
      stat_consumption: "sensor.solar_production",
      name: "Solar device",
    },
    { resource: "electricity", stat_consumption: "sensor.battery_discharge" },
  ];
  if (withChildren) {
    devices.push({
      resource: "electricity",
      stat_consumption: "sensor.battery_charge",
      included_in_stat: "sensor.grid_consumption",
    });
  }
  return { ...prefs, devices };
};

const config: EnergyDevicesDetailGraphCardConfig = {
  type: "energy-devices-detail-graph",
};

const baseParams = {
  localize,
  locale,
  states,
  formatEntityName,
  darkMode: false,
  config,
  computedStyles,
  now,
  untrackedOrder,
} as const;

describe("generateEnergyDevicesDetailGraphData", () => {
  it("matches snapshot for a small hourly dataset (no compare)", () => {
    const energyData = generateEnergyData(1, {
      days: 1,
      period: "hour",
      prefs: buildPrefs(false),
    });
    expect(
      generateEnergyDevicesDetailGraphData({ ...baseParams, energyData })
    ).toMatchSnapshot();
  });

  it("matches snapshot with compare data (untracked compare path)", () => {
    const energyData = generateEnergyData(2, {
      days: 1,
      period: "hour",
      compare: true,
      prefs: buildPrefs(false),
    });
    expect(
      generateEnergyDevicesDetailGraphData({ ...baseParams, energyData })
    ).toMatchSnapshot();
  });

  it("matches snapshot with child devices (included_in_stat path)", () => {
    const energyData = generateEnergyData(3, {
      days: 1,
      period: "hour",
      prefs: buildPrefs(true),
    });
    expect(
      generateEnergyDevicesDetailGraphData({ ...baseParams, energyData })
    ).toMatchSnapshot();
  });

  it("matches snapshot for 5minute period (period offset path)", () => {
    const energyData = generateEnergyData(4, {
      days: 1,
      period: "5minute",
      prefs: buildPrefs(false),
    });
    expect(
      generateEnergyDevicesDetailGraphData({ ...baseParams, energyData })
    ).toMatchSnapshot();
  });

  it("matches snapshot for daily period (no period offset)", () => {
    const energyData = generateEnergyData(5, {
      days: 7,
      period: "day",
      prefs: buildPrefs(false),
    });
    expect(
      generateEnergyDevicesDetailGraphData({ ...baseParams, energyData })
    ).toMatchSnapshot();
  });

  it("respects max_devices config", () => {
    const energyData = generateEnergyData(6, {
      days: 1,
      period: "hour",
      prefs: buildPrefs(false),
    });
    expect(
      generateEnergyDevicesDetailGraphData({
        ...baseParams,
        config: { ...config, max_devices: 2 },
        energyData,
      })
    ).toMatchSnapshot();
  });

  it("large month-of-hourly digest is stable (no compare)", () => {
    const energyData = generateEnergyData(7, {
      days: 31,
      period: "hour",
      prefs: buildPrefs(true),
    });
    expect(
      digestResult(
        generateEnergyDevicesDetailGraphData({ ...baseParams, energyData })
      )
    ).toMatchSnapshot();
  });

  it("large month-of-hourly digest is stable (with compare)", () => {
    const energyData = generateEnergyData(8, {
      days: 31,
      period: "hour",
      compare: true,
      prefs: buildPrefs(true),
    });
    expect(
      digestResult(
        generateEnergyDevicesDetailGraphData({ ...baseParams, energyData })
      )
    ).toMatchSnapshot();
  });

  // Regression test for #52937/#52938: at the start of the day only the first
  // hour has data. The untracked bars must center on the same period midpoint
  // as the device bars (one stack, not two), and the whole day must be
  // zero-filled so ECharts keeps the configured axis range instead of
  // expanding it around the lone bucket.
  it("keeps a lone first-of-day bucket on the shared zero-filled grid", () => {
    const HOUR = 60 * 60 * 1000;
    const full = generateEnergyData(12, {
      days: 1,
      period: "hour",
      prefs: buildPrefs(false),
    });
    const firstStart = full.start.getTime();
    const energyData = {
      ...full,
      stats: Object.fromEntries(
        Object.entries(full.stats).map(([id, rows]) => [
          id,
          rows.filter((row) => row.start === firstStart),
        ])
      ),
    };

    const result = generateEnergyDevicesDetailGraphData({
      ...baseParams,
      energyData,
    });

    const nonZeroXs = new Set<number>();
    for (const series of result.chartData) {
      if (!series.data?.length) {
        continue;
      }
      // Every non-empty series covers the full day grid...
      const xs = series.data.map((item: any) =>
        Number(item?.value?.[0] ?? item?.[0])
      );
      assert.equal(xs.length, 24);
      const sorted = [...xs].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i++) {
        assert.equal(sorted[i] - sorted[i - 1], HOUR);
      }
      for (const [index, item] of (series.data as any[]).entries()) {
        const y = Number(item?.value?.[1] ?? item?.[1]);
        if (y !== 0) {
          nonZeroXs.add(xs[index]);
        }
      }
    }
    // ...and all real values stack on the single bucket midpoint.
    assert.deepEqual([...nonZeroXs], [firstStart + HOUR / 2]);
  });

  // The seeded fixtures above all happen to produce fully-negative untracked
  // (devices reference the source stats, so they consume all of used_total).
  // These two cases pin the branches those snapshots can't reach.
  describe("negative untracked series", () => {
    const NEGATIVE_NAME =
      "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.over_reported_consumption";

    const isNegativeSeries = (id: unknown) =>
      typeof id === "string" && id.includes("untracked-negative");

    it("omits the over-reported series when untracked is all positive", () => {
      // Grid-only with no export keeps used_total >= 0, and the device
      // references a stat with no data, so untracked == used_total >= 0.
      const gridPrefs = generateEnergyPreferences({ grid: true });
      const prefs: EnergyPreferences = {
        ...gridPrefs,
        sources: gridPrefs.sources.map((s) =>
          isGridSource(s) ? { ...s, stat_energy_to: null } : s
        ),
        devices: [
          {
            resource: "electricity",
            stat_consumption: "sensor.device_without_stats",
            name: "Phantom",
          },
        ],
      };
      const energyData = generateEnergyData(9, {
        days: 1,
        period: "hour",
        prefs,
      });
      const result = generateEnergyDevicesDetailGraphData({
        ...baseParams,
        energyData,
      });

      // No negative series and no extra legend item for clean data.
      assert.isFalse(result.chartData.some((d) => isNegativeSeries(d.id)));
      assert.isUndefined(
        result.legendData?.find((l) => l.name === NEGATIVE_NAME)
      );

      // The positive untracked series still carries the genuine (>= 0) values.
      const untracked = result.chartData.find(
        (d) =>
          typeof d.id === "string" &&
          d.id.startsWith("untracked-") &&
          !isNegativeSeries(d.id)
      );
      assert.exists(untracked);
      const ys = (untracked!.data as any[]).map((p) => p.value?.[1] ?? p?.[1]);
      assert.isTrue(ys.every((y) => y >= 0));
      assert.isTrue(ys.some((y) => y > 0));
    });

    it("adds a toggleable over-reported series when negatives exist", () => {
      // buildPrefs devices reference the source stats -> negative untracked.
      const energyData = generateEnergyData(1, {
        days: 1,
        period: "hour",
        prefs: buildPrefs(false),
      });
      const result = generateEnergyDevicesDetailGraphData({
        ...baseParams,
        energyData,
      });

      const negative = result.chartData.find((d) => isNegativeSeries(d.id));
      assert.exists(negative);
      // It carries negative values and shares the devices stack.
      const ys = (negative!.data as any[]).map((p) => p.value?.[1] ?? p?.[1]);
      assert.isTrue(ys.some((y) => y < 0));
      assert.equal(negative!.stack, "devices");

      // The positive untracked is clamped to >= 0 (negatives moved to the
      // separate series).
      const untracked = result.chartData.find(
        (d) =>
          typeof d.id === "string" &&
          d.id.startsWith("untracked-") &&
          !isNegativeSeries(d.id)
      );
      const posYs = (untracked!.data as any[]).map(
        (p) => p.value?.[1] ?? p?.[1]
      );
      assert.isTrue(posYs.every((y) => y >= 0));

      // A dedicated, non-clickable legend item paired with the compare series.
      const legend = result.legendData?.find((l) => l.name === NEGATIVE_NAME);
      assert.exists(legend);
      assert.equal(legend!.id, negative!.id);
      assert.isTrue(legend!.noLabelClick);
      assert.deepEqual(legend!.secondaryIds, [`compare-${negative!.id}`]);
    });
  });

  it("clamps a parent's untracked part when it was added mid-bucket", () => {
    // The parent started reporting partway through the second day, so its
    // change for that day is smaller than its child's full-day change.
    const dayMs = 24 * 60 * 60 * 1000;
    const start = new Date("2025-09-01T00:00:00Z");
    const day1 = start.getTime() + 27 * dayMs;
    const day2 = day1 + dayMs;
    const bucket = (ts: number, change: number) => ({
      start: ts,
      end: ts + dayMs,
      change,
    });
    const gridPrefs = generateEnergyPreferences({ grid: true });
    const energyData = {
      ...generateEnergyData(1, { days: 1, prefs: gridPrefs }),
      start,
      end: new Date(start.getTime() + 30 * dayMs),
      prefs: {
        ...gridPrefs,
        sources: gridPrefs.sources.map((s) =>
          isGridSource(s) ? { ...s, stat_energy_to: null } : s
        ),
        devices: [
          {
            resource: "electricity" as const,
            stat_consumption: "sensor.server_rack",
          },
          {
            resource: "electricity" as const,
            stat_consumption: "sensor.server",
            included_in_stat: "sensor.server_rack",
          },
        ],
      },
      stats: {
        "sensor.grid_consumption": [bucket(day1, 30), bucket(day2, 30.62)],
        "sensor.server": [bucket(day1, 4), bucket(day2, 4.01)],
        "sensor.server_rack": [bucket(day2, 1.64)],
      },
    };
    const result = generateEnergyDevicesDetailGraphData({
      ...baseParams,
      energyData,
    });

    const points = (d: (typeof result.chartData)[number]) =>
      (d.data as any[]).map((p) => p.value ?? p);
    const parent = result.chartData.find(
      (d) => typeof d.id === "string" && d.id.startsWith("sensor.server_rack")
    );
    assert.exists(parent);
    assert.isTrue(points(parent!).every(([, y]) => y >= 0));

    // The stack still adds up to the grid usage for that day.
    const day2Total = result.chartData
      .flatMap(points)
      .filter(([, , ts]) => ts === day2)
      .reduce((acc, [, y]) => acc + y, 0);
    assert.closeTo(day2Total, 30.62, 1e-9);
    assert.isFalse(
      result.chartData.some(
        (d) => typeof d.id === "string" && d.id.includes("untracked-negative")
      )
    );
  });

  it("shows only the gas devices, measured against the gas sources", () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const start = new Date("2025-09-01T00:00:00Z");
    const day1 = start.getTime();
    const day2 = day1 + dayMs;
    const bucket = (ts: number, change: number) => ({
      start: ts,
      end: ts + dayMs,
      change,
    });
    const prefs = {
      ...generateEnergyPreferences({ grid: true, gas: true }),
      devices: [
        ...buildPrefs(false).devices,
        {
          resource: "gas" as const,
          stat_consumption: "sensor.stove",
          name: "Stove",
        },
      ],
    };
    const energyData = {
      ...generateEnergyData(1, { days: 1, prefs }),
      start,
      end: new Date(day2 + dayMs),
      stats: {
        // Electricity devices must not show up in the gas graph
        "sensor.grid_consumption": [bucket(day1, 30), bucket(day2, 30)],
        "sensor.gas_consumption": [bucket(day1, 10), bucket(day2, 12)],
        "sensor.stove": [bucket(day1, 4), bucket(day2, 5)],
      },
    };
    const result = generateEnergyDevicesDetailGraphData({
      ...baseParams,
      resource: "gas",
      energyData,
    });
    assert.equal(result.unit, energyData.units.gas);
    // Untracked is the gas sources minus the stove: (10 - 4) + (12 - 5)
    assert.deepEqual(
      result.legendData?.map((l) => [l.name, l.value]),
      [
        ["Stove", "9 m³"],
        [
          "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.untracked_consumption",
          "13 m³",
        ],
      ]
    );
  });

  it("shows only the water devices, measured against the water sources", () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const start = new Date("2025-09-01T00:00:00Z");
    const day1 = start.getTime();
    const day2 = day1 + dayMs;
    const bucket = (ts: number, change: number) => ({
      start: ts,
      end: ts + dayMs,
      change,
    });
    const basePrefs = generateEnergyPreferences({ gas: true, water: true });
    const prefs = {
      ...basePrefs,
      devices: [
        ...buildPrefs(false).devices,
        {
          resource: "gas" as const,
          stat_consumption: "sensor.stove",
          name: "Stove",
        },
        {
          resource: "water" as const,
          stat_consumption: "sensor.shower",
          name: "Shower",
        },
      ],
    };
    const waterSource = prefs.sources.find((s) => s.resource === "water");
    assert.exists(waterSource);
    const waterStatId = (waterSource as { stat_energy_from: string })
      .stat_energy_from;
    const energyData = {
      ...generateEnergyData(1, { days: 1, prefs }),
      start,
      end: new Date(day2 + dayMs),
      units: { electricity: "kWh", gas: "m³", water: "L", heat: "kWh" },
      stats: {
        "sensor.gas_consumption": [bucket(day1, 100), bucket(day2, 100)],
        "sensor.stove": [bucket(day1, 40), bucket(day2, 50)],
        [waterStatId]: [bucket(day1, 10), bucket(day2, 12)],
        "sensor.shower": [bucket(day1, 4), bucket(day2, 5)],
      },
    };
    const result = generateEnergyDevicesDetailGraphData({
      ...baseParams,
      resource: "water",
      energyData,
    });
    assert.equal(result.unit, "L");
    // Untracked is the water sources minus the shower: (10 - 4) + (12 - 5)
    assert.deepEqual(
      result.legendData?.map((l) => [l.name, l.value]),
      [
        ["Shower", "9\u00a0L"],
        [
          "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.untracked_consumption",
          "13\u00a0L",
        ],
      ]
    );
  });

  it("shows only the heat devices in kWh, measured against the heat sources", () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const start = new Date("2025-09-01T00:00:00Z");
    const day1 = start.getTime();
    const day2 = day1 + dayMs;
    const bucket = (ts: number, change: number) => ({
      start: ts,
      end: ts + dayMs,
      change,
    });
    const prefs = {
      ...generateEnergyPreferences({ gas: true, heat: true }),
      devices: [
        ...buildPrefs(false).devices,
        {
          resource: "gas" as const,
          stat_consumption: "sensor.stove",
          name: "Stove",
        },
        {
          resource: "heat" as const,
          stat_consumption: "sensor.radiator",
          name: "Radiator",
        },
      ],
    };
    const energyData = {
      ...generateEnergyData(1, { days: 1, prefs }),
      start,
      end: new Date(day2 + dayMs),
      units: { electricity: "kWh", gas: "m³", water: "L", heat: "kWh" },
      stats: {
        "sensor.gas_consumption": [bucket(day1, 100), bucket(day2, 100)],
        "sensor.stove": [bucket(day1, 40), bucket(day2, 50)],
        "sensor.heat_consumption": [bucket(day1, 10), bucket(day2, 12)],
        "sensor.radiator": [bucket(day1, 4), bucket(day2, 5)],
      },
    };
    const result = generateEnergyDevicesDetailGraphData({
      ...baseParams,
      resource: "heat",
      energyData,
    });
    assert.equal(result.unit, "kWh");
    // Untracked is the heat sources minus the radiator: (10 - 4) + (12 - 5)
    assert.deepEqual(
      result.legendData?.map((l) => [l.name, l.value]),
      [
        ["Radiator", "9\u00a0kWh"],
        [
          "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.untracked_consumption",
          "13\u00a0kWh",
        ],
      ]
    );
  });
});

describe("limitTooltipParams", () => {
  const param = (seriesId: string, value: number) =>
    ({
      seriesId,
      seriesName: seriesId,
      color: "#000",
      value: [1000, value, 900],
    }) as CallbackDataParams;
  const otherName = (count: number) => `${count} others`;
  const devices = (count: number, prefix = "") =>
    Array.from({ length: count }, (_, i) =>
      param(`${prefix}sensor.device_${i}-${i}`, i + 1)
    );
  const summary = (params: CallbackDataParams[]) =>
    params.map((p) => [p.seriesName, (p.value as number[])[1]]);

  it("sorts devices largest first without folding up to one extra row", () => {
    const result = limitTooltipParams(devices(4), 3, otherName);
    expect(result.map((p) => p.seriesId)).toEqual([
      "sensor.device_3-3",
      "sensor.device_2-2",
      "sensor.device_1-1",
      "sensor.device_0-0",
    ]);
  });

  it("folds the smallest devices and keeps untracked and zero rows", () => {
    const params = [
      param("untracked-1", 0.5),
      param("untracked-negative-1", -0.2),
      param("sensor.off-99", 0),
      ...devices(6),
    ];
    const result = limitTooltipParams(params, 3, otherName);
    expect(summary(result)).toEqual([
      ["sensor.device_5-5", 6],
      ["sensor.device_4-4", 5],
      ["sensor.device_3-3", 4],
      ["3 others", 6],
      ["untracked-1", 0.5],
      ["untracked-negative-1", -0.2],
      ["sensor.off-99", 0],
    ]);
    expect(result[3]).toMatchObject({
      seriesId: "other-devices",
      color: "transparent",
      value: [1000, 6, 900],
    });
  });

  it("does not fold devices the formatter hides as 0", () => {
    const params = [
      ...Array.from({ length: 10 }, (_, i) =>
        param(`sensor.a_${i}-${i}`, 0.00049)
      ),
      param("sensor.b_0-0", 0.0004),
      param("sensor.b_1-1", 0.0004),
      ...devices(2),
    ];
    const result = limitTooltipParams(params, 2, otherName);
    expect(result.map((p) => p.seriesId)).not.toContain("other-devices");
  });

  it("limits the compare period on its own", () => {
    const result = limitTooltipParams(
      [...devices(2), ...devices(5, "compare-")],
      2,
      otherName
    );
    expect(result.map((p) => p.seriesId)).toEqual([
      "sensor.device_1-1",
      "sensor.device_0-0",
      "compare-sensor.device_4-4",
      "compare-sensor.device_3-3",
      "compare-other-devices",
    ]);
  });
});

describe("hourly device chart zoom", () => {
  const start = new Date("2026-03-08T00:00:00Z");
  const end = new Date("2026-03-08T23:59:59Z");
  const hour = 3600000;

  it.each([22.5, 23.5, 24.5])(
    "uses the displayed %f-hour extent for the zoom and tick limits",
    (hours) => {
      const max = new Date(start.getTime() + hours * hour);
      const options = getDeviceZoomOptions("electricity", start, end, {
        type: "time",
        min: start,
        max,
      });
      expect(options.minZoomSpan).toBeCloseTo(600 / hours);
      expect(options.xAxis).toMatchObject({
        min: start,
        max,
        minInterval: hour,
      });
    }
  );

  it("leaves other resources and daily statistics alone", () => {
    const axis = { type: "time" as const, min: start, max: end };
    expect(getDeviceZoomOptions("water", start, end, axis)).toEqual({});
    const weekEnd = new Date("2026-03-14T23:59:59Z");
    expect(
      getDeviceZoomOptions("electricity", start, weekEnd, {
        ...axis,
        max: weekEnd,
      })
    ).toEqual({});
  });
});
