import type { HassConfig } from "home-assistant-js-websocket";
import { describe, expect, it, vi } from "vitest";
import type {
  EnergyData,
  EnergyInfo,
  EnergyPreferences,
} from "../../src/data/energy";
import {
  calculateGridImportPrice,
  computeStandbyPower,
  computeStandbyPowerFromStatistics,
  fetchStandbyPowerStatistics,
  getStandbyPowerWindow,
} from "../../src/data/energy_standby";
import type { Statistics, StatisticValue } from "../../src/data/recorder";
import type { FrontendLocaleData } from "../../src/data/translation";
import { TimeZone } from "../../src/data/translation";
import type { HomeAssistant } from "../../src/types";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const START = Date.UTC(2026, 10, 1);
const getDayKey = (timestamp: number) => Math.floor(timestamp / DAY);

const locale = { time_zone: TimeZone.server } as FrontendLocaleData;
const config = { time_zone: "UTC" } as HassConfig;

/** kWh per hour for a number of days, from a function of day and hour. */
const hourly = (
  days: number,
  fn: (day: number, hour: number) => number | undefined
): Record<number, number> => {
  const values: Record<number, number> = {};
  for (let day = 0; day < days; day++) {
    for (let hour = 0; hour < 24; hour++) {
      const value = fn(day, hour);
      if (value !== undefined) {
        values[START + day * DAY + hour * HOUR] = value;
      }
    }
  }
  return values;
};

const toStats = (values: Record<number, number>): StatisticValue[] =>
  Object.entries(values).map(([start, change]) => ({
    start: Number(start),
    end: Number(start) + HOUR,
    change,
  }));

const info: EnergyInfo = {
  cost_sensors: {},
  fixed_cost_sensors: {},
  solar_forecast_domains: [],
};

const makePrefs = (prefs: Partial<EnergyPreferences>): EnergyPreferences => ({
  energy_sources: [],
  device_consumption: [],
  device_consumption_water: [],
  device_consumption_gas: [],
  device_consumption_heat: [],
  fixed_costs: [],
  ...prefs,
});

describe("computeStandbyPower", () => {
  it("takes the mean of the lowest hours of each day", () => {
    // 0.1, 0.2 and 0.3 kWh are the three lowest hours
    const used = hourly(5, (_day, hour) => (hour < 3 ? (hour + 1) / 10 : 1));
    const result = computeStandbyPower(used, {}, { getDayKey })!;
    expect(result.power).toBeCloseTo(200);
    expect(result.days).toBe(5);
    expect(result.energyPerYear).toBeCloseTo(1752);
    // 0.2 kWh x 24 h of the 21.6 kWh used per day
    expect(result.share).toBeCloseTo(4.8 / 21.6);
  });

  it("finds the quiet hours wherever they are in the day", () => {
    // A heat pump runs at night, the home is quiet in the afternoon
    const used = hourly(4, (_day, hour) =>
      hour >= 13 && hour < 16 ? 0.15 : 2
    );
    expect(computeStandbyPower(used, {}, { getDayKey })!.power).toBeCloseTo(
      150
    );
  });

  it("takes the median of the days", () => {
    // One day away from home and one day with a sensor outage
    const used = hourly(7, (day) => (day === 2 ? 0 : day === 5 ? 0.6 : 0.15));
    expect(computeStandbyPower(used, {}, { getDayKey })!.power).toBeCloseTo(
      150
    );
  });

  it("leaves out days without enough hours", () => {
    const used = hourly(5, (day, hour) =>
      day === 4 ? (hour < 6 ? 0.01 : undefined) : 0.15
    );
    const result = computeStandbyPower(used, {}, { getDayKey })!;
    expect(result.days).toBe(4);
    expect(result.power).toBeCloseTo(150);
  });

  it("returns nothing without enough days", () => {
    const used = hourly(2, () => 0.15);
    expect(computeStandbyPower(used, {}, { getDayKey })).toBeUndefined();
    expect(computeStandbyPower({}, {}, { getDayKey })).toBeUndefined();
  });

  it("measures the devices in the quiet hours", () => {
    const used = hourly(5, (_day, hour) => (hour < 3 ? 0.15 : 1));
    const result = computeStandbyPower(
      used,
      {
        fridge: hourly(5, () => 0.04),
        // Only runs outside the quiet hours
        oven: hourly(5, (_day, hour) => (hour === 18 ? 2 : 0)),
      },
      { getDayKey }
    )!;
    expect(result.devices.fridge).toBeCloseTo(40);
    expect(result.devices.oven).toBe(0);
    expect(result.untracked).toBeCloseTo(110);
  });

  it("scales the devices down to the standby power", () => {
    // Each device is on in two of the three days, the home's median is 100 W
    const used = hourly(3, (day) => (day === 2 ? 0.2 : 0.1));
    const result = computeStandbyPower(
      used,
      {
        fridge: hourly(3, (day) => (day === 1 ? 0 : 0.1)),
        freezer: hourly(3, (day) => (day === 0 ? 0 : 0.1)),
      },
      { getDayKey }
    )!;
    expect(result.power).toBeCloseTo(100);
    expect(result.devices.fridge).toBeCloseTo(50);
    expect(result.devices.freezer).toBeCloseTo(50);
    expect(result.untracked).toBe(0);
  });
});

describe("computeStandbyPowerFromStatistics", () => {
  it("uses the home consumption behind solar and export", () => {
    // 0.15 kWh used each hour. At midday solar covers it and exports the rest.
    const solar = (hour: number) => (hour >= 10 && hour < 16 ? 1 : 0);
    const stats: Statistics = {
      grid_in: toStats(hourly(5, (_day, hour) => (solar(hour) ? 0 : 0.15))),
      grid_out: toStats(hourly(5, (_day, hour) => (solar(hour) ? 0.85 : 0))),
      solar: toStats(hourly(5, (_day, hour) => solar(hour))),
      fridge: toStats(hourly(5, () => 0.05)),
      freezer: toStats(hourly(5, () => 0.02)),
    };
    const result = computeStandbyPowerFromStatistics(
      {
        info,
        prefs: makePrefs({
          energy_sources: [
            {
              type: "grid",
              stat_energy_from: "grid_in",
              stat_energy_to: "grid_out",
              stat_cost: null,
              entity_energy_price: null,
              number_energy_price: null,
              stat_compensation: null,
              entity_energy_price_export: null,
              number_energy_price_export: null,
            },
            {
              type: "solar",
              stat_energy_from: "solar",
              config_entry_solar_forecast: null,
            },
          ],
          device_consumption: [
            { stat_consumption: "fridge" },
            // Part of the fridge statistic, so not counted again
            { stat_consumption: "freezer", included_in_stat: "fridge" },
          ],
        }),
      },
      stats,
      { getDayKey }
    )!;
    expect(result.power).toBeCloseTo(150);
    expect(result.share).toBeCloseTo(1);
    expect(result.devices).toEqual({ fridge: expect.closeTo(50) });
    expect(result.untracked).toBeCloseTo(100);
  });

  it("leaves out the hours without grid import statistics", () => {
    // The grid meter drops out for three hours each night, solar reports on
    const prefs = makePrefs({
      energy_sources: [
        {
          type: "grid",
          stat_energy_from: "grid_in",
          stat_energy_to: null,
          stat_cost: null,
          entity_energy_price: null,
          number_energy_price: null,
          stat_compensation: null,
          entity_energy_price_export: null,
          number_energy_price_export: null,
        },
        {
          type: "solar",
          stat_energy_from: "solar",
          config_entry_solar_forecast: null,
        },
      ],
    });
    const result = computeStandbyPowerFromStatistics(
      { info, prefs },
      {
        grid_in: toStats(
          hourly(5, (_day, hour) => (hour >= 2 && hour < 5 ? undefined : 0.15))
        ),
        solar: toStats(hourly(5, () => 0)),
      },
      { getDayKey }
    )!;
    expect(result.power).toBeCloseTo(150);
    expect(result.days).toBe(5);
  });

  it.each([
    ["no rows", { grid_in: [] }],
    ["no statistics", {}],
  ])(
    "gives nothing when the grid import has %s",
    (_name: string, gridStats: Statistics) => {
      const prefs = makePrefs({
        energy_sources: [
          {
            type: "grid",
            stat_energy_from: "grid_in",
            stat_energy_to: null,
            stat_cost: null,
            entity_energy_price: null,
            number_energy_price: null,
            stat_compensation: null,
            entity_energy_price_export: null,
            number_energy_price_export: null,
          },
          {
            type: "solar",
            stat_energy_from: "solar",
            config_entry_solar_forecast: null,
          },
        ],
      });
      expect(
        computeStandbyPowerFromStatistics(
          { info, prefs },
          { ...gridStats, solar: toStats(hourly(5, () => 0)) },
          { getDayKey }
        )
      ).toBeUndefined();
    }
  );
});

describe("fetchStandbyPowerStatistics", () => {
  const start = new Date(START);
  const end = new Date(START + 30 * DAY);
  const mockCallWS = () => {
    const callWS = vi.fn();
    return { callWS, typed: callWS as unknown as HomeAssistant["callWS"] };
  };

  it("shares a request between cards with the same energy data", async () => {
    const { callWS, typed } = mockCallWS();
    const stats: Statistics = { grid_in: [] };
    callWS.mockResolvedValue(stats);
    const data = {} as EnergyData;

    const first = fetchStandbyPowerStatistics(typed, data, start, end, ["a"]);
    const second = fetchStandbyPowerStatistics(typed, data, start, end, ["a"]);
    expect(await first).toBe(stats);
    expect(await second).toBe(stats);
    // Also once the request is done
    await fetchStandbyPowerStatistics(typed, data, start, end, ["a"]);
    expect(callWS).toHaveBeenCalledTimes(1);
    expect(callWS).toHaveBeenCalledWith({
      type: "recorder/statistics_during_period",
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      statistic_ids: ["a"],
      period: "hour",
      units: { energy: "kWh" },
      types: ["change"],
    });
  });

  it("fetches again for another window, statistic or new energy data", async () => {
    const { callWS, typed } = mockCallWS();
    callWS.mockResolvedValue({});
    const data = {} as EnergyData;

    await fetchStandbyPowerStatistics(typed, data, start, end, ["a"]);
    await fetchStandbyPowerStatistics(typed, data, start, new Date(START), [
      "a",
    ]);
    await fetchStandbyPowerStatistics(typed, data, start, end, ["a", "b"]);
    await fetchStandbyPowerStatistics(typed, {} as EnergyData, start, end, [
      "a",
    ]);
    expect(callWS).toHaveBeenCalledTimes(4);
  });

  it("tries again after a failed request", async () => {
    const { callWS, typed } = mockCallWS();
    callWS.mockRejectedValueOnce(new Error("timeout"));
    callWS.mockResolvedValue({ grid_in: [] });
    const data = {} as EnergyData;

    const first = fetchStandbyPowerStatistics(typed, data, start, end, ["a"]);
    const second = fetchStandbyPowerStatistics(typed, data, start, end, ["a"]);
    await expect(first).rejects.toThrow("timeout");
    await expect(second).rejects.toThrow("timeout");
    expect(
      await fetchStandbyPowerStatistics(typed, data, start, end, ["a"])
    ).toEqual({ grid_in: [] });
    expect(callWS).toHaveBeenCalledTimes(2);
  });
});

describe("computeStandbyPowerFromStatistics with a home battery", () => {
  it("counts what the battery delivers and leaves out what it stores", () => {
    // 0.15 kWh used each hour. Solar charges the battery at midday and the
    // battery runs the home in the evening, when nothing comes from the grid.
    const solar = (hour: number) => hour >= 10 && hour < 16;
    const discharging = (hour: number) => hour >= 18;
    const stats: Statistics = {
      grid_in: toStats(
        hourly(5, (_day, hour) => (solar(hour) || discharging(hour) ? 0 : 0.15))
      ),
      grid_out: toStats(hourly(5, (_day, hour) => (solar(hour) ? 0.35 : 0))),
      solar: toStats(hourly(5, (_day, hour) => (solar(hour) ? 1 : 0))),
      battery_in: toStats(hourly(5, (_day, hour) => (solar(hour) ? 0.5 : 0))),
      battery_out: toStats(
        hourly(5, (_day, hour) => (discharging(hour) ? 0.15 : 0))
      ),
    };
    const result = computeStandbyPowerFromStatistics(
      {
        info,
        prefs: makePrefs({
          energy_sources: [
            {
              type: "grid",
              stat_energy_from: "grid_in",
              stat_energy_to: "grid_out",
              stat_cost: null,
              entity_energy_price: null,
              number_energy_price: null,
              stat_compensation: null,
              entity_energy_price_export: null,
              number_energy_price_export: null,
            },
            {
              type: "solar",
              stat_energy_from: "solar",
              config_entry_solar_forecast: null,
            },
            {
              type: "battery",
              stat_energy_from: "battery_out",
              stat_energy_to: "battery_in",
            },
          ],
        }),
      },
      stats,
      { getDayKey }
    )!;
    expect(result.power).toBeCloseTo(150);
    expect(result.share).toBeCloseTo(1);
    expect(result.untracked).toBeCloseTo(150);
  });
});

describe("calculateGridImportPrice", () => {
  const grid = (stat_cost: string | null) =>
    makePrefs({
      energy_sources: [
        {
          type: "grid",
          stat_energy_from: "grid_in",
          stat_energy_to: null,
          stat_cost,
          entity_energy_price: null,
          number_energy_price: null,
          stat_compensation: null,
          entity_energy_price_export: null,
          number_energy_price_export: null,
        },
      ],
    });
  const stats: Statistics = {
    grid_in: toStats(hourly(1, () => 1)),
    cost: toStats(hourly(1, (_day, hour) => (hour < 12 ? 0.2 : 0.4))),
  };

  it("divides the cost by the imported energy", () => {
    expect(calculateGridImportPrice(grid("cost"), info, stats)).toBeCloseTo(
      0.3
    );
    expect(
      calculateGridImportPrice(
        grid(null),
        { ...info, cost_sensors: { grid_in: "cost" } },
        stats
      )
    ).toBeCloseTo(0.3);
  });

  it("returns nothing without a cost", () => {
    expect(calculateGridImportPrice(grid(null), info, stats)).toBeUndefined();
    expect(
      calculateGridImportPrice(grid("cost"), info, { grid_in: stats.grid_in })
    ).toBeUndefined();
  });

  it("only counts the hours that have a cost", () => {
    expect(
      calculateGridImportPrice(grid("cost"), info, {
        grid_in: stats.grid_in,
        cost: toStats(hourly(1, (_day, hour) => (hour < 12 ? 0.3 : undefined))),
      })
    ).toBeCloseTo(0.3);
  });

  it("returns a price of zero or lower", () => {
    expect(
      calculateGridImportPrice(grid("cost"), info, {
        grid_in: stats.grid_in,
        cost: toStats(hourly(1, () => 0)),
      })
    ).toBe(0);
    expect(
      calculateGridImportPrice(grid("cost"), info, {
        grid_in: stats.grid_in,
        cost: toStats(hourly(1, () => -0.05)),
      })
    ).toBeCloseTo(-0.05);
  });
});

describe("getStandbyPowerWindow", () => {
  const now = new Date("2026-12-16T10:30:00Z");

  it("uses a period of a week or longer", () => {
    const start = new Date("2026-11-01T00:00:00Z");
    expect(
      getStandbyPowerWindow(
        start,
        new Date("2026-11-30T23:59:59.999Z"),
        locale,
        config,
        now
      )
    ).toEqual({
      start,
      end: new Date("2026-12-01T00:00:00Z"),
      widened: false,
    });
  });

  it("uses a period of exactly a week", () => {
    expect(
      getStandbyPowerWindow(
        new Date("2026-12-07T00:00:00Z"),
        new Date("2026-12-13T23:59:59.999Z"),
        locale,
        config,
        now
      ).widened
    ).toBe(false);
  });

  it("widens a shorter period to the 30 days up to its end", () => {
    expect(
      getStandbyPowerWindow(
        new Date("2026-12-10T00:00:00Z"),
        new Date("2026-12-10T23:59:59.999Z"),
        locale,
        config,
        now
      )
    ).toEqual({
      start: new Date("2026-11-11T00:00:00Z"),
      end: new Date("2026-12-11T00:00:00Z"),
      widened: true,
    });
  });

  it("widens a period that is not over to the 30 days before today", () => {
    expect(
      getStandbyPowerWindow(
        new Date("2026-12-16T00:00:00Z"),
        new Date("2026-12-16T23:59:59.999Z"),
        locale,
        config,
        now
      )
    ).toEqual({
      start: new Date("2026-11-16T00:00:00Z"),
      end: new Date("2026-12-16T00:00:00Z"),
      widened: true,
    });
  });

  it("ends at the current hour for a longer period that is not over", () => {
    expect(
      getStandbyPowerWindow(
        new Date("2026-12-01T00:00:00Z"),
        new Date("2026-12-31T23:59:59.999Z"),
        locale,
        config,
        now
      )
    ).toEqual({
      start: new Date("2026-12-01T00:00:00Z"),
      end: new Date("2026-12-16T10:00:00Z"),
      widened: false,
    });
  });

  it("limits a long period to the last 366 days", () => {
    expect(
      getStandbyPowerWindow(
        new Date("2024-01-01T00:00:00Z"),
        new Date("2025-12-31T23:59:59.999Z"),
        locale,
        config,
        now
      ).start
    ).toEqual(new Date("2024-12-31T00:00:00Z"));
  });
});
