import { addDays, endOfDay, startOfDay } from "date-fns";
import type { HassConfig } from "home-assistant-js-websocket";
import { afterEach, assert, describe, it, vi } from "vitest";

import { calcDate } from "../../src/common/datetime/calc_date";
import {
  type FrontendLocaleData,
  NumberFormat,
  TimeFormat,
  FirstWeekday,
  DateFormat,
  TimeZone,
} from "../../src/data/translation";
import {
  calculateGridNetCost,
  calculateResourceCost,
  backfillPowerStatsFromHourly,
  computeConsumptionSingle,
  computeTotalPower,
  computeEnergyLabel,
  computeEnergyDeviceLabels,
  formatConsumptionShort,
  calculateSolarConsumedGauge,
  formatPowerShort,
  getNextEnergyPeriodStart,
  getEnergyDefaultPeriodStorageKey,
  getEnergyFirstStatisticAt,
  getEnergyLiveDayPeriod,
  shouldFallbackEnergyPeriodToYesterday,
  getEnergyDataCollection,
  getReferencedStatisticIds,
  saveEnergyPreferences,
  EMPTY_PREFERENCES,
  CompareMode,
  computeConsumptionData,
  getReferencedStatisticIdsPower,
  energySourcesByType,
} from "../../src/data/energy";
import type {
  DeviceConsumptionEnergyPreference,
  EnergyData,
  EnergyPreferences,
  GridSourceTypeEnergyPreference,
  EnergySource,
  EnergySumData,
  FixedCostEnergyPreference,
} from "../../src/data/energy";
import type { DeviceRegistryEntry } from "../../src/data/device/device_registry";
import type { EntityRegistryDisplayEntry } from "../../src/data/entity/entity_registry";
import { StatisticMeanType } from "../../src/data/recorder";
import type { Statistics, StatisticsMetaData } from "../../src/data/recorder";
import { createMockEntityState, createMockHass } from "../fixtures/hass";

const checkConsumptionResult = (
  input: {
    from_grid: number | undefined;
    to_grid: number | undefined;
    solar: number | undefined;
    to_battery: number | undefined;
    from_battery: number | undefined;
  },
  exact = true,
  options?: Parameters<typeof computeConsumptionSingle>[1]
): {
  grid_to_battery: number;
  battery_to_grid: number;
  solar_to_battery: number;
  solar_to_grid: number;
  used_solar: number;
  used_grid: number;
  used_battery: number;
  used_total: number;
} => {
  const result = computeConsumptionSingle(input, options);
  if (exact) {
    const measured = options?.measured;
    assert.equal(
      result.used_total,
      result.used_solar + result.used_battery + result.used_grid
    );
    assert.equal(
      input.to_grid || 0,
      result.solar_to_grid + result.battery_to_grid
    );
    assert.equal(
      (input.to_battery || 0) +
        (measured?.grid_to_battery || 0) +
        (measured?.solar_to_battery || 0),
      result.grid_to_battery + result.solar_to_battery
    );
    assert.equal(
      input.solar || 0,
      result.solar_to_battery + result.solar_to_grid + result.used_solar
    );
    assert.equal(
      input.from_grid || 0,
      result.used_grid + result.grid_to_battery
    );
    assert.equal(
      (input.from_battery || 0) +
        (measured?.battery_to_home || 0) +
        (measured?.battery_to_grid || 0),
      result.used_battery + result.battery_to_grid
    );
  }
  return result;
};

describe("Energy Short Format Test", () => {
  // Create default to not have to specify a not relevant TimeFormat over and over again.
  const defaultLocale: FrontendLocaleData = {
    language: "en",
    number_format: NumberFormat.language,
    time_format: TimeFormat.language,
    date_format: DateFormat.language,
    time_zone: TimeZone.local,
    first_weekday: FirstWeekday.language,
  };

  it("No Unit conversion", () => {
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0, "Wh"),
      "0\u00A0Wh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0, "kWh"),
      "0\u00A0Wh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0, "kWh", "kWh"),
      "0\u00A0kWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0, "GWh"),
      "0\u00A0Wh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0, "GWh", "GWh"),
      "0\u00A0GWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0, "gal"),
      "0\u00A0gal"
    );

    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 10000.12345, "gal"),
      "10,000\u00A0gal"
    );

    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 1.2345, "kWh"),
      "1.23\u00A0kWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 10.12345, "kWh"),
      "10.1\u00A0kWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 500.12345, "kWh"),
      "500\u00A0kWh"
    );

    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 10.01, "kWh"),
      "10\u00A0kWh"
    );
  });
  it("Upward Unit conversion", () => {
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 1512.34567, "kWh"),
      "1.51\u00A0MWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 15123.4567, "kWh"),
      "15.1\u00A0MWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 151234.5678, "kWh"),
      "151\u00A0MWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 1512345.6789, "kWh"),
      "1.51\u00A0GWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 15123456789.9, "kWh"),
      "15.1\u00A0TWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 15123456789000.9, "kWh"),
      "15,123\u00A0TWh"
    );
  });
  it("Downward Unit conversion", () => {
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0.00012, "kWh"),
      "0.12\u00A0Wh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0.12345, "kWh"),
      "123\u00A0Wh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0.00001234, "TWh"),
      "12.3\u00A0MWh"
    );
  });
  it("Negativ Consumption", () => {
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, -500.123, "kWh"),
      "-500\u00A0kWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, -1234.56, "kWh"),
      "-1.23\u00A0MWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, -0.001234, "kWh"),
      "-1.23\u00A0Wh"
    );
  });
  it("Conversion with target unit", () => {
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0.00012, "kWh", "Wh"),
      "0.12\u00A0Wh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0.00012, "kWh", "kWh"),
      "0\u00A0kWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0.01012, "kWh", "kWh"),
      "0.01\u00A0kWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 0.00012, "kWh", "MWh"),
      "0\u00A0MWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 10.12345, "kWh", "kWh"),
      "10.1\u00A0kWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 10.12345, "kWh", "ZZZZZWh"),
      "10.1\u00A0kWh"
    );
    assert.strictEqual(
      formatConsumptionShort(defaultLocale, 151234.5678, "kWh", "MWh"),
      "151\u00A0MWh"
    );
  });
  it("Power Short Format", () => {
    assert.strictEqual(formatPowerShort(defaultLocale, 0), "0\u00A0W");
    assert.strictEqual(formatPowerShort(defaultLocale, 10), "10\u00A0W");
    assert.strictEqual(formatPowerShort(defaultLocale, 12.2), "12\u00A0W");
    assert.strictEqual(formatPowerShort(defaultLocale, 999), "999\u00A0W");
    assert.strictEqual(formatPowerShort(defaultLocale, 1000), "1\u00A0kW");
    assert.strictEqual(formatPowerShort(defaultLocale, 1234), "1.234\u00A0kW");
    assert.strictEqual(formatPowerShort(defaultLocale, 10_500), "10.5\u00A0kW");
    assert.strictEqual(
      formatPowerShort(defaultLocale, 1_500_000),
      "1.5\u00A0MW"
    );
    assert.strictEqual(formatPowerShort(defaultLocale, -1500), "-1.5\u00A0kW");
  });
});

describe("Energy Usage Calculation Tests", () => {
  it("Consuming Energy From the Grid", () => {
    [0, 5, 1000].forEach((x) => {
      assert.deepEqual(
        checkConsumptionResult({
          from_grid: x,
          to_grid: undefined,
          solar: undefined,
          to_battery: undefined,
          from_battery: undefined,
        }),
        {
          grid_to_battery: 0,
          battery_to_grid: 0,
          used_solar: 0,
          used_grid: x,
          used_battery: 0,
          used_total: x,
          solar_to_battery: 0,
          solar_to_grid: 0,
        }
      );
    });
  });
  it("Solar production, consuming some and returning the remainder to grid.", () => {
    (
      [
        [2.99, false], // unsolveable : solar < to_grid
        [3, true],
        [10, true],
        [100, true],
      ] as any
    ).forEach(([s, exact]) => {
      assert.deepEqual(
        checkConsumptionResult(
          {
            from_grid: 0,
            to_grid: 3,
            solar: s,
            to_battery: undefined,
            from_battery: undefined,
          },
          exact
        ),
        {
          grid_to_battery: 0,
          battery_to_grid: 0,
          used_solar: Math.min(s, Math.max(0, s - 3)),
          used_grid: 0,
          used_battery: 0,
          used_total: s - 3,
          solar_to_battery: 0,
          solar_to_grid: Math.min(3, s),
        }
      );
    });
  });
  it("Solar production with simultaneous grid consumption. Excess solar returned to the grid.", () => {
    (
      [
        [0, 0, true],
        [3, 0, true],
        [0, 3, true],
        [5, 4, true],
        [4, 5, true],
        [10, 3, true],
        [3, 7, true],
        [3, 7.1, false], // unsolveable: to_grid > solar
      ] as any
    ).forEach(([from_grid, to_grid, exact]) => {
      assert.deepEqual(
        checkConsumptionResult(
          {
            from_grid,
            to_grid,
            solar: 7,
            to_battery: undefined,
            from_battery: undefined,
          },
          exact
        ),
        {
          grid_to_battery: 0,
          battery_to_grid: 0,
          used_solar: Math.max(0, 7 - to_grid),
          used_grid: from_grid - Math.max(0, to_grid - 7),
          used_total: from_grid - to_grid + 7,
          used_battery: 0,
          solar_to_battery: 0,
          solar_to_grid: Math.min(7, to_grid),
        }
      );
    });
  });
  it("Charging the battery from the grid", () => {
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 5,
        to_grid: 0,
        solar: 0,
        to_battery: 3,
        from_battery: 0,
      }),
      {
        grid_to_battery: 3,
        battery_to_grid: 0,
        used_solar: 0,
        used_grid: 2,
        used_battery: 0,
        used_total: 2,
        solar_to_battery: 0,
        solar_to_grid: 0,
      }
    );
  });
  it("Consuming from the grid and battery simultaneously", () => {
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 5,
        to_grid: 0,
        solar: 0,
        to_battery: 0,
        from_battery: 5,
      }),
      {
        grid_to_battery: 0,
        battery_to_grid: 0,
        used_solar: 0,
        used_grid: 5,
        used_battery: 5,
        used_total: 10,
        solar_to_battery: 0,
        solar_to_grid: 0,
      }
    );
  });
  it("Consuming some battery and returning some battery to the grid", () => {
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 0,
        to_grid: 4,
        solar: 0,
        to_battery: 0,
        from_battery: 5,
      }),
      {
        grid_to_battery: 0,
        battery_to_grid: 4,
        used_solar: 0,
        used_grid: 0,
        used_battery: 1,
        used_total: 1,
        solar_to_battery: 0,
        solar_to_grid: 0,
      }
    );
  });
  it("Charging and discharging the battery to/from the grid in the same interval.", () => {
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 5,
        to_grid: 1,
        solar: 0,
        to_battery: 3,
        from_battery: 1,
      }),
      {
        grid_to_battery: 3,
        battery_to_grid: 1,
        used_solar: 0,
        used_grid: 2,
        used_battery: 0,
        used_total: 2,
        solar_to_battery: 0,
        solar_to_grid: 0,
      }
    );
  });

  it("Charging the battery with no solar sensor.", () => {
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 5,
        to_grid: 0,
        solar: undefined,
        to_battery: 3,
        from_battery: 0,
      }),
      {
        grid_to_battery: 3,
        battery_to_grid: 0,
        used_solar: 0,
        used_grid: 2,
        used_battery: 0,
        used_total: 2,
        solar_to_battery: 0,
        solar_to_grid: 0,
      }
    );
  });
  it("Discharging battery to grid while also consuming from grid.", () => {
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 5,
        to_grid: 4,
        solar: 0,
        to_battery: 0,
        from_battery: 4,
      }),
      {
        grid_to_battery: 0,
        battery_to_grid: 4,
        used_solar: 0,
        used_grid: 5,
        used_battery: 0,
        used_total: 5,
        solar_to_grid: 0,
        solar_to_battery: 0,
      }
    );
  });

  it("Grid, solar, and battery", () => {
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 5,
        to_grid: 3,
        solar: 7,
        to_battery: 3,
        from_battery: 0,
      }),
      {
        grid_to_battery: 0,
        battery_to_grid: 0,
        used_solar: 1,
        used_grid: 5,
        used_battery: 0,
        used_total: 6,
        solar_to_battery: 3,
        solar_to_grid: 3,
      }
    );
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 5,
        to_grid: 3,
        solar: 7,
        to_battery: 3,
        from_battery: 10,
      }),
      {
        grid_to_battery: 0,
        battery_to_grid: 0,
        used_solar: 1,
        used_grid: 5,
        used_battery: 10,
        used_total: 16,
        solar_to_battery: 3,
        solar_to_grid: 3,
      }
    );
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 2,
        to_grid: 7,
        solar: 7,
        to_battery: 1,
        from_battery: 1,
      }),
      {
        grid_to_battery: 0,
        battery_to_grid: 1,
        used_solar: 0,
        used_grid: 2,
        used_battery: 0,
        used_total: 2,
        solar_to_battery: 1,
        solar_to_grid: 6,
      }
    );
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 2,
        to_grid: 7,
        solar: 9,
        to_battery: 1,
        from_battery: 1,
      }),
      {
        grid_to_battery: 0,
        battery_to_grid: 0,
        used_solar: 1,
        used_grid: 2,
        used_battery: 1,
        used_total: 4,
        solar_to_battery: 1,
        solar_to_grid: 7,
      }
    );
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 5,
        to_grid: 3,
        solar: 1,
        to_battery: 0,
        from_battery: 2,
      }),
      {
        grid_to_battery: 0,
        battery_to_grid: 2,
        used_solar: 0,
        used_grid: 5,
        used_battery: 0,
        used_total: 5,
        solar_to_battery: 0,
        solar_to_grid: 1,
      }
    );
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 6,
        to_grid: 0,
        solar: 3,
        to_battery: 6,
        from_battery: 6,
      }),
      {
        grid_to_battery: 3,
        battery_to_grid: 0,
        used_solar: 0,
        used_grid: 3,
        used_battery: 6,
        solar_to_battery: 3,
        solar_to_grid: 0,
        used_total: 9,
      }
    );
  });
  it("Solar -> Battery -> Grid", () => {
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 0,
        to_grid: 1,
        solar: 1,
        to_battery: 1,
        from_battery: 1,
      }),
      {
        grid_to_battery: 0,
        battery_to_grid: 1,
        used_solar: 0,
        used_grid: 0,
        used_battery: 0,
        solar_to_battery: 1,
        solar_to_grid: 0,
        used_total: 0,
      }
    );
  });
  it("Solar -> Grid && Grid -> Battery", () => {
    assert.deepEqual(
      checkConsumptionResult({
        from_grid: 1,
        to_grid: 1,
        solar: 1,
        to_battery: 1,
        from_battery: 0,
      }),
      {
        grid_to_battery: 1,
        battery_to_grid: 0,
        used_solar: 0,
        used_grid: 0,
        used_battery: 0,
        solar_to_battery: 0,
        solar_to_grid: 1,
        used_total: 0,
      }
    );
  });

  it("bug #25387", () => {
    assert.deepEqual(
      checkConsumptionResult(
        {
          from_grid: 0.059,
          to_grid: 48.0259,
          solar: 61.22,
          to_battery: 5.716,
          from_battery: 4.83,
        },
        false
      ),
      {
        grid_to_battery: 0,
        battery_to_grid: 0,
        used_solar: 7.478099999999998,
        used_grid: 0.05899999999999572,
        used_battery: 4.83,
        solar_to_battery: 5.716,
        solar_to_grid: 48.0259,
        used_total: 12.367099999999994,
      }
    );
  });
});

describe("Measured battery flows", () => {
  const noTotals = { to_battery: undefined, from_battery: undefined };

  it("keeps grid charging that an estimate would call solar charging", () => {
    assert.deepEqual(
      checkConsumptionResult(
        { from_grid: 6, to_grid: 3, solar: 8, ...noTotals },
        true,
        {
          measured: {
            grid_to_battery: 2,
            solar_to_battery: 3,
            battery_to_home: 4,
            battery_to_grid: 1,
          },
        }
      ),
      {
        grid_to_battery: 2,
        battery_to_grid: 1,
        solar_to_battery: 3,
        solar_to_grid: 2,
        used_solar: 3,
        used_grid: 4,
        used_battery: 4,
        used_total: 11,
      }
    );
  });

  it("estimates only the batteries configured with totals", () => {
    assert.deepEqual(
      checkConsumptionResult(
        { from_grid: 5, to_grid: 1, solar: 4, to_battery: 1, from_battery: 2 },
        true,
        {
          measured: {
            grid_to_battery: 2,
            solar_to_battery: 0,
            battery_to_home: 1,
            battery_to_grid: 0,
          },
        }
      ),
      {
        grid_to_battery: 2,
        battery_to_grid: 0,
        solar_to_battery: 1,
        solar_to_grid: 1,
        used_solar: 2,
        used_grid: 3,
        used_battery: 3,
        used_total: 8,
      }
    );
  });

  it("takes the home reading as the total and leaves out battery to home", () => {
    assert.deepEqual(
      computeConsumptionSingle(
        { from_grid: 6, to_grid: 3, solar: 8, ...noTotals },
        {
          measured: {
            grid_to_battery: 2,
            solar_to_battery: 3,
            battery_to_home: 4,
            battery_to_grid: 1,
          },
          used_total: 10,
        }
      ),
      {
        grid_to_battery: 2,
        battery_to_grid: 1,
        solar_to_battery: 3,
        solar_to_grid: 2,
        used_solar: 3,
        used_grid: 3,
        used_battery: 4,
        used_total: 10,
      }
    );
  });

  it("keeps solar charging without a solar source out of the home load", () => {
    assert.deepEqual(
      computeConsumptionSingle(
        { from_grid: 5, to_grid: 0, solar: undefined, ...noTotals },
        {
          measured: {
            grid_to_battery: 0,
            solar_to_battery: 2,
            battery_to_home: 1,
            battery_to_grid: 0,
          },
        }
      ),
      {
        grid_to_battery: 0,
        battery_to_grid: 0,
        solar_to_battery: 2,
        solar_to_grid: 0,
        used_solar: 0,
        used_grid: 5,
        used_battery: 1,
        used_total: 6,
      }
    );
  });

  it("keeps grid charging out of the home load without a grid import meter", () => {
    const { consumption } = computeConsumptionData(
      {
        solar: { 1: 3 },
        grid_to_battery: { 1: 2 },
        solar_to_battery: { 1: 0 },
        battery_to_home: { 1: 1 },
        battery_to_grid: { 1: 0 },
        to_battery_totals: {},
        from_battery_totals: {},
        total: {},
        timestamps: [1],
      },
      undefined
    );
    assert.equal(consumption.used_total[1], 4);
    assert.equal(consumption.used_solar[1], 3);
    assert.equal(consumption.grid_to_battery[1], 2);
  });

  it("keeps battery to grid without an export meter out of the home load", () => {
    assert.deepEqual(
      computeConsumptionSingle(
        { from_grid: 3, to_grid: undefined, solar: 0, ...noTotals },
        {
          measured: {
            grid_to_battery: 0,
            solar_to_battery: 0,
            battery_to_home: 0,
            battery_to_grid: 1,
          },
        }
      ),
      {
        grid_to_battery: 0,
        battery_to_grid: 1,
        solar_to_battery: 0,
        solar_to_grid: 0,
        used_solar: 0,
        used_grid: 3,
        used_battery: 0,
        used_total: 3,
      }
    );
  });

  it("keeps one battery charging another as battery to home", () => {
    assert.deepEqual(
      checkConsumptionResult(
        { from_grid: 3, to_grid: 0, solar: 0, to_battery: 2, from_battery: 0 },
        true,
        {
          measured: {
            grid_to_battery: 0,
            solar_to_battery: 0,
            battery_to_home: 2,
            battery_to_grid: 0,
          },
        }
      ),
      {
        grid_to_battery: 2,
        battery_to_grid: 0,
        solar_to_battery: 0,
        solar_to_grid: 0,
        used_solar: 0,
        used_grid: 1,
        used_battery: 2,
        used_total: 3,
      }
    );
  });

  it("never lowers grid charging above the grid import", () => {
    assert.deepEqual(
      computeConsumptionSingle(
        { from_grid: 2, to_grid: 0, solar: 4, ...noTotals },
        {
          measured: {
            grid_to_battery: 3,
            solar_to_battery: 0,
            battery_to_home: 0,
            battery_to_grid: 0,
          },
        }
      ),
      {
        grid_to_battery: 3,
        battery_to_grid: 0,
        solar_to_battery: 0,
        solar_to_grid: 0,
        used_solar: 3,
        used_grid: 0,
        used_battery: 0,
        used_total: 3,
      }
    );
  });
});

describe("computeConsumptionSingle on live power", () => {
  // The power Sankey card's own copy of the estimate, before it called
  // computeConsumptionSingle
  const legacyPowerFlows = (
    { solar, from_grid, to_grid, from_battery, to_battery },
    homePower: number | undefined
  ) => {
    const used_total =
      homePower ?? from_grid + solar + from_battery - to_grid - to_battery;
    let solar_remaining = solar;
    let grid_remaining = from_grid;
    let battery_remaining = from_battery;
    let to_battery_remaining = to_battery;
    let to_grid_remaining = to_grid;
    let used_total_remaining = Math.max(used_total, 0);
    let grid_to_battery = 0;
    const excess = Math.max(
      0,
      Math.min(to_battery_remaining, grid_remaining - used_total_remaining)
    );
    grid_to_battery += excess;
    to_battery_remaining -= excess;
    grid_remaining -= excess;
    const solar_to_battery = Math.min(solar_remaining, to_battery_remaining);
    to_battery_remaining -= solar_to_battery;
    solar_remaining -= solar_to_battery;
    const solar_to_grid = Math.min(solar_remaining, to_grid_remaining);
    to_grid_remaining -= solar_to_grid;
    solar_remaining -= solar_to_grid;
    const battery_to_grid = Math.min(battery_remaining, to_grid_remaining);
    battery_remaining -= battery_to_grid;
    const grid_to_battery_2 = Math.min(grid_remaining, to_battery_remaining);
    grid_to_battery += grid_to_battery_2;
    grid_remaining -= grid_to_battery_2;
    const used_solar = Math.min(used_total_remaining, solar_remaining);
    used_total_remaining -= used_solar;
    const used_battery = Math.min(battery_remaining, used_total_remaining);
    used_total_remaining -= used_battery;
    const used_grid = Math.min(used_total_remaining, grid_remaining);
    return {
      grid_to_battery,
      battery_to_grid,
      solar_to_battery,
      solar_to_grid,
      used_solar,
      used_grid,
      used_battery,
      used_total: Math.max(0, used_total),
    };
  };

  it("matches the card's former estimate, with and without a home sensor", () => {
    const watts = [0, 150, 1234.5, 4000];
    for (const solar of watts) {
      for (const grid of [-2500, -150, ...watts]) {
        for (const battery of [-3000, -200, ...watts]) {
          for (const homePower of [undefined, 0, 900, 5000]) {
            const input = {
              solar,
              from_grid: Math.max(grid, 0),
              to_grid: Math.max(-grid, 0),
              from_battery: Math.max(battery, 0),
              to_battery: Math.max(-battery, 0),
            };
            const flows = computeConsumptionSingle(input, {
              used_total: homePower,
            });
            assert.deepEqual(
              { ...flows, used_total: Math.max(0, flows.used_total) },
              legacyPowerFlows(input, homePower)
            );
          }
        }
      }
    }
  });
});

describe("Self-consumed solar gauge tests", () => {
  it("no battery", () => {
    const hasBattery = false;
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        total: {},
        timestamps: [0],
      }),
      undefined
    );
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        solar: {
          "0": 0,
        },
        total: {
          solar: 0,
        },
        timestamps: [0],
      }),
      undefined
    );
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        solar: {
          "0": 1,
          "1": 3,
        },
        total: {
          solar: 4,
        },
        timestamps: [0, 1],
      }),
      100
    );
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        solar: {
          "0": 1,
          "1": 3,
        },
        to_grid: {
          "1": 1,
        },
        total: {
          solar: 4,
          to_grid: 1,
        },
        timestamps: [0, 1],
      }),
      75
    );
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        solar: {
          "0": 1,
          "1": 3,
        },
        to_grid: {
          "0": 1,
          "1": 3,
        },
        total: {
          solar: 4,
          to_grid: 4,
        },
        timestamps: [0, 1],
      }),
      0
    );
  });
  it("with battery", () => {
    const hasBattery = true;
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        total: {},
        timestamps: [0],
      }),
      undefined
    );
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        solar: {
          "0": 0,
        },
        total: {
          solar: 0,
        },
        timestamps: [0],
      }),
      undefined
    );
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        solar: {
          "0": 1,
          "1": 3,
        },
        total: {
          solar: 4,
        },
        timestamps: [0, 1],
      }),
      100
    );
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        solar: {
          "0": 1,
          "1": 3,
        },
        to_grid: {
          "1": 1,
        },
        total: {
          solar: 4,
        },
        timestamps: [0, 1],
      }),
      75
    );
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        solar: {
          "10": 1,
        },
        to_grid: {
          "0": 1,
          "1": 1,
          "2": 1,
          "3": 1,
        },
        from_battery: {
          "0": 1,
          "1": 1,
          "2": 1,
          "3": 1,
        },
        total: {
          solar: 1,
        },
        timestamps: [0, 1, 2, 3, 10],
      }),
      // As the battery is discharged from unknown source, it does not affect solar production number.
      100
    );
    assert.deepEqual(
      calculateSolarConsumedGauge(hasBattery, {
        solar: {
          "0": 10,
        },
        to_battery: {
          "0": 10,
        },
        to_grid: {
          "1": 3,
          "3": 1,
        },
        from_battery: {
          "1": 3,
          "2": 2,
          "3": 2,
          "4": 3,
          "5": 100, // Unknown source, not counted
        },
        total: {
          solar: 10,
        },
        timestamps: [0, 1, 2, 3, 4, 5],
      }),
      // As the battery is discharged from unknown source, it does not affect solar production number.
      60
    );
  });
  it("complex battery/solar/grid", () => {
    const hasBattery = true;

    const value = calculateSolarConsumedGauge(hasBattery, {
      solar: {
        "1": 6,
        "2": 0,
        "3": 7,
      },
      to_battery: {
        "1": 5,
        "2": 5,
        "3": 7,
      },
      to_grid: {
        "0": 5,
        "10": 1,
        "11": 1,
        "12": 5,
        "13": 3,
      },
      from_grid: {
        "2": 5,
      },
      from_battery: {
        "0": 5,
        "10": 3,
        "11": 4,
        "12": 5,
        "13": 5,
      },
      total: {
        // Total is mostly don't care when hasBattery, only hourly values are used
        solar: 13,
      },
      timestamps: [0, 1, 2, 3, 10, 11, 12, 13],
    });
    // "1"  - consumed 1 solar, 5 sent to battery
    // "10" - consumed 2/3 of solar energy stored in battery
    // "11" - consumed 3/4 of solar energy stored in battery
    // "12" - skipped as this is energy from grid, not counted
    // "13" - consumed 2/5 of solar energy stored in battery
    const expectedNumerator = 1 + 2 + 3 + 0 + 2; // 8
    const expectedDenominator = 1 + 3 + 4 + 0 + 5; // 13
    assert.equal(
      Math.round(value!),
      Math.round((expectedNumerator / expectedDenominator) * 100)
    );
  });

  it("complex battery/solar/grid #2", () => {
    const hasBattery = true;
    const value = calculateSolarConsumedGauge(hasBattery, {
      solar: {
        "0": 100,
        "2": 100,
      },
      to_battery: {
        "0": 100,
        "1": 100,
        "2": 100,
      },
      to_grid: {
        "10": 50,
      },
      from_grid: {
        "1": 100,
      },
      from_battery: {
        "10": 300,
      },
      total: {
        solar: 200,
        to_battery: 300,
        to_grid: 50,
        from_grid: 100,
        from_battery: 300,
      },
      timestamps: [0, 1, 2, 10],
    });
    const expectedNumerator = 200 - 50;
    const expectedDenominator = 200; // ignoring 100 from grid
    assert.equal(
      Math.round(value!),
      Math.round((expectedNumerator / expectedDenominator) * 100)
    );
  });
});

// Pin the time zone (via TimeZone.server) so energy period tests do not
// depend on the machine's local zone.
const energyPeriodLocale: FrontendLocaleData = {
  language: "en",
  number_format: NumberFormat.language,
  time_format: TimeFormat.language,
  date_format: DateFormat.language,
  time_zone: TimeZone.server,
  first_weekday: FirstWeekday.language,
};
const energyPeriodConfig = { time_zone: "America/New_York" } as HassConfig;
const energyPeriodDay = (now: Date, offset = 0) => {
  const day = calcDate(
    now,
    addDays,
    energyPeriodLocale,
    energyPeriodConfig,
    offset
  );
  return {
    start: calcDate(day, startOfDay, energyPeriodLocale, energyPeriodConfig),
    end: calcDate(day, endOfDay, energyPeriodLocale, energyPeriodConfig),
  };
};

describe("getNextEnergyPeriodStart", () => {
  const isMidnight = (date: Date) =>
    calcDate(
      date,
      startOfDay,
      energyPeriodLocale,
      energyPeriodConfig
    ).getTime() === date.getTime();

  it("rolls the real-time view over at midnight, statistics an hour later", () => {
    const now = new Date("2026-06-19T15:30:00-04:00");

    const realTime = getNextEnergyPeriodStart(
      true,
      now,
      energyPeriodLocale,
      energyPeriodConfig
    );
    const statistics = getNextEnergyPeriodStart(
      false,
      now,
      energyPeriodLocale,
      energyPeriodConfig
    );

    // Real-time rolls over exactly at the next midnight.
    assert.isTrue(isMidnight(realTime));
    assert.equal(
      realTime.getTime(),
      new Date("2026-06-20T00:00:00-04:00").getTime()
    );

    // Statistics roll over an hour after midnight, on the same day boundary.
    assert.equal(statistics.getTime() - realTime.getTime(), 60 * 60 * 1000);
    assert.equal(
      calcDate(
        statistics,
        startOfDay,
        energyPeriodLocale,
        energyPeriodConfig
      ).getTime(),
      realTime.getTime()
    );
  });

  it("advances the real-time view to the next midnight when called after midnight", () => {
    const now = new Date("2026-06-20T00:30:00-04:00");

    const realTime = getNextEnergyPeriodStart(
      true,
      now,
      energyPeriodLocale,
      energyPeriodConfig
    );

    assert.isTrue(isMidnight(realTime));
    // Next midnight is June 21, not the already-passed June 20 midnight.
    assert.equal(
      realTime.getTime(),
      new Date("2026-06-21T00:00:00-04:00").getTime()
    );
  });

  it("wakes a non-today live day at today 01:00 during hour 0", () => {
    const now = new Date("2026-06-20T00:30:00-04:00");
    const todayOne = new Date("2026-06-20T01:00:00-04:00").getTime();

    for (const offset of [-1, -2]) {
      assert.equal(
        getNextEnergyPeriodStart(
          false,
          now,
          energyPeriodLocale,
          energyPeriodConfig,
          energyPeriodDay(now, offset).start
        ).getTime(),
        todayOne
      );
    }
  });

  it("keeps tomorrow 01:00 when statistics is already on today during hour 0", () => {
    const now = new Date("2026-06-20T00:30:00-04:00");

    assert.equal(
      getNextEnergyPeriodStart(
        false,
        now,
        energyPeriodLocale,
        energyPeriodConfig,
        energyPeriodDay(now).start
      ).getTime(),
      new Date("2026-06-21T01:00:00-04:00").getTime()
    );
  });
});

describe("shouldFallbackEnergyPeriodToYesterday", () => {
  it("is true for the statistics view before 01:00", () => {
    const now = new Date("2026-06-20T00:30:00-04:00");
    assert.isTrue(
      shouldFallbackEnergyPeriodToYesterday(
        false,
        now,
        energyPeriodLocale,
        energyPeriodConfig
      )
    );
    assert.equal(
      getEnergyFirstStatisticAt(
        now,
        energyPeriodLocale,
        energyPeriodConfig
      ).getTime(),
      new Date("2026-06-20T01:00:00-04:00").getTime()
    );
  });

  it("is false at 01:00 and for the real-time view", () => {
    const atOne = new Date("2026-06-20T01:00:00-04:00");
    const beforeOne = new Date("2026-06-20T00:30:00-04:00");
    assert.isFalse(
      shouldFallbackEnergyPeriodToYesterday(
        false,
        atOne,
        energyPeriodLocale,
        energyPeriodConfig
      )
    );
    assert.isFalse(
      shouldFallbackEnergyPeriodToYesterday(
        true,
        beforeOne,
        energyPeriodLocale,
        energyPeriodConfig
      )
    );
  });
});

describe("getEnergyLiveDayPeriod", () => {
  it("keeps yesterday during hour 0 when that is the current period", () => {
    const now = new Date("2026-06-20T00:30:00-04:00");
    const { start, end } = energyPeriodDay(now, -1);
    const live = getEnergyLiveDayPeriod(
      false,
      now,
      energyPeriodLocale,
      energyPeriodConfig,
      start
    );
    assert.equal(live.start.getTime(), start.getTime());
    assert.equal(live.end.getTime(), end.getTime());
  });

  it("keeps today during hour 0 when the user already picked today", () => {
    const now = new Date("2026-06-20T00:30:00-04:00");
    const { start, end } = energyPeriodDay(now);
    const live = getEnergyLiveDayPeriod(
      false,
      now,
      energyPeriodLocale,
      energyPeriodConfig,
      start
    );
    assert.equal(live.start.getTime(), start.getTime());
    assert.equal(live.end.getTime(), end.getTime());
  });

  it("advances a stale yesterday to today after 01:00", () => {
    const now = new Date("2026-06-20T10:00:00-04:00");
    const live = getEnergyLiveDayPeriod(
      false,
      now,
      energyPeriodLocale,
      energyPeriodConfig,
      energyPeriodDay(now, -1).start
    );
    const expected = energyPeriodDay(now);
    assert.equal(live.start.getTime(), expected.start.getTime());
    assert.equal(live.end.getTime(), expected.end.getTime());
  });

  it("advances a two-day-old live day to today", () => {
    const now = new Date("2026-06-20T10:00:00-04:00");
    const live = getEnergyLiveDayPeriod(
      false,
      now,
      energyPeriodLocale,
      energyPeriodConfig,
      energyPeriodDay(now, -2).start
    );
    const expected = energyPeriodDay(now);
    assert.equal(live.start.getTime(), expected.start.getTime());
    assert.equal(live.end.getTime(), expected.end.getTime());
  });

  it("falls back to yesterday for a stale live day during hour 0", () => {
    const now = new Date("2026-06-20T00:30:00-04:00");
    const live = getEnergyLiveDayPeriod(
      false,
      now,
      energyPeriodLocale,
      energyPeriodConfig,
      energyPeriodDay(now, -2).start
    );
    const expected = energyPeriodDay(now, -1);
    assert.equal(live.start.getTime(), expected.start.getTime());
    assert.equal(live.end.getTime(), expected.end.getTime());
  });
});

describe("getEnergyDataCollection cache", () => {
  it("reuses collections per connection and key and clears their preferences", async () => {
    const hass = createMockHass();
    const otherHass = createMockHass();
    for (const mockHass of [hass, otherHass]) {
      Object.assign(mockHass, {
        connection: {
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          connected: true,
        },
      });
    }
    const options = {
      callWS: hass.callWS,
      entities: hass.entities,
      states: hass.states,
      locale: hass.locale,
      config: hass.config,
      panelUrl: hass.panelUrl,
      prefs: EMPTY_PREFERENCES,
      key: "energy_cache",
    };
    const collection = getEnergyDataCollection(hass.connection, options);
    const otherKey = getEnergyDataCollection(hass.connection, {
      ...options,
      key: "energy_cache_other",
    });
    const otherConnection = getEnergyDataCollection(
      otherHass.connection,
      options
    );
    assert.strictEqual(
      getEnergyDataCollection(hass.connection, options),
      collection
    );
    assert.strictEqual(
      Reflect.get(hass.connection, "_energy_cache"),
      collection
    );
    assert.strictEqual(
      Reflect.get(hass.connection, "_energy_cache_other"),
      otherKey
    );
    assert.strictEqual(
      Reflect.get(otherHass.connection, "_energy_cache"),
      otherConnection
    );
    assert.notStrictEqual(otherKey, collection);
    assert.notStrictEqual(otherConnection, collection);

    hass.callWS = vi.fn().mockResolvedValue(EMPTY_PREFERENCES);
    await saveEnergyPreferences(
      hass.callWS,
      hass.connection,
      hass.panelUrl,
      EMPTY_PREFERENCES
    );
    assert.isUndefined(collection.prefs);
    assert.isUndefined(otherKey.prefs);
    assert.strictEqual(otherConnection.prefs, EMPTY_PREFERENCES);
    assert.strictEqual(
      getEnergyDataCollection(hass.connection, options),
      collection
    );
  });
});

describe("getEnergyDataCollection overlapping refreshes", () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  const createCollection = (
    key = "energy_overlapping",
    prefs: EnergyPreferences = EMPTY_PREFERENCES
  ) => {
    const hass = createMockHass();
    const pending: {
      resolve: (info: {
        cost_sensors: Record<string, string>;
        fixed_cost_sensors: Record<string, string>;
        solar_forecast_domains: string[];
      }) => void;
      reject: (error: Error) => void;
    }[] = [];
    const callWS = vi.fn((msg: { type: string }) => {
      if (msg.type.startsWith("recorder/")) {
        return Promise.resolve(
          msg.type === "recorder/get_statistics_metadata" ? [] : {}
        );
      }
      if (msg.type !== "energy/info") {
        throw new Error(`unexpected ${msg.type}`);
      }
      return new Promise((resolve, reject) => {
        pending.push({ resolve, reject });
      });
    });
    Object.assign(hass, {
      connection: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        connected: true,
      },
      callWS,
    });
    const collection = getEnergyDataCollection(hass.connection, {
      callWS: hass.callWS,
      entities: hass.entities,
      states: hass.states,
      locale: hass.locale,
      config: hass.config,
      panelUrl: hass.panelUrl,
      key,
      prefs,
    });
    collection.setPeriod(
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-01-31T23:59:59Z")
    );
    return { collection, pending, connection: hass.connection, callWS };
  };

  const complete = async (
    request: ReturnType<typeof createCollection>["pending"][number]
  ) => {
    request.resolve({
      cost_sensors: {},
      fixed_cost_sensors: {},
      solar_forecast_domains: [],
    });
    await vi.advanceTimersByTimeAsync(0);
  };

  it.each([true, false])(
    "keeps today's data on resubscribe within the grace period (already loaded: %s)",
    async (loaded) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
      const { collection, pending } = createCollection();
      collection.setPeriod(startOfDay(new Date()), endOfDay(new Date()));
      const unsub = collection.subscribe(() => undefined);
      if (loaded) {
        await complete(pending[0]);
      }
      unsub();
      // The Home summary reapplies today's range before every subscription.
      collection.setPeriod(startOfDay(new Date()), endOfDay(new Date()));
      const received = vi.fn();
      const unsubAgain = collection.subscribe(received);
      if (!loaded) {
        await complete(pending[0]);
      }
      await vi.advanceTimersByTimeAsync(0);
      assert.equal(pending.length, 1);
      assert.equal(received.mock.calls.length, 1);
      assert.strictEqual(received.mock.calls[0][0], collection.state);
      unsubAgain();
      await vi.advanceTimersByTimeAsync(5000);
    }
  );

  it.each([true, false])(
    "refreshes Home across midnight within the grace period (already loaded: %s)",
    async (loaded) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T23:59:58Z"));
      const { collection, pending } = createCollection();
      collection.setPeriod(startOfDay(new Date()), endOfDay(new Date()));
      const unsub = collection.subscribe(() => undefined);
      if (loaded) {
        await complete(pending[0]);
      }
      unsub();
      await vi.advanceTimersByTimeAsync(3000);
      // Home selects today before subscribing, so the collection's live-day
      // catch-up sees no further period change.
      collection.setPeriod(startOfDay(new Date()), endOfDay(new Date()));
      const received = vi.fn();
      const unsubAgain = collection.subscribe(received);
      await vi.advanceTimersByTimeAsync(0);
      assert.equal(pending.length, 2);
      assert.equal(received.mock.calls.length, 0);
      if (!loaded) {
        await complete(pending[0]);
      }
      // An obsolete completion must not clear the current request's marker.
      const unsubSecond = collection.subscribe(() => undefined);
      assert.equal(pending.length, 2);
      await complete(pending[1]);
      assert.equal(received.mock.calls.length, 1);
      assert.equal(
        collection.state?.start.getTime(),
        startOfDay(new Date()).getTime()
      );
      unsubSecond();
      unsubAgain();
      await vi.advanceTimersByTimeAsync(5000);
    }
  );

  it("keeps an in-flight result when the comparison mode is reapplied", async () => {
    vi.useFakeTimers();
    const { collection, pending } = createCollection();
    collection.setCompare(CompareMode.PREVIOUS);
    const received = vi.fn();
    const unsub = collection.subscribe(received);
    collection.setCompare(CompareMode.PREVIOUS);
    await complete(pending[0]);
    assert.equal(received.mock.calls.length, 1);
    assert.equal(collection.state?.compareMode, CompareMode.PREVIOUS);
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it("re-publishes combineSources without refetching and remembers only explicit choices", async () => {
    vi.useFakeTimers();
    const solar = {
      resource: "electricity",
      type: "production",
      stat_energy_from: "sensor.solar",
    };
    const prefs = {
      ...EMPTY_PREFERENCES,
      sources: [solar, { ...solar, stat_energy_from: "sensor.solar_2" }],
    } as EnergyPreferences;
    const { collection, pending } = createCollection(undefined, prefs);
    const received: EnergyData[] = [];
    const unsub = collection.subscribe((data) => received.push(data));
    await complete(pending[0]);
    collection.setDefaultCombineSources(false);
    collection.setDefaultCombineSources(true);
    assert.isUndefined(createCollection().collection.combineSources);
    collection.setCombineSources(true);
    assert.equal(pending.length, 1);
    assert.deepEqual(
      received.map((data) => data.combineSources),
      [undefined, false, true]
    );
    assert.strictEqual(received[2].stats, received[0].stats);
    assert.isTrue(createCollection().collection.combineSources);
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it("does not apply combineSources while no source type is configured twice", async () => {
    vi.useFakeTimers();
    const { collection, pending } = createCollection();
    const received: EnergyData[] = [];
    const unsub = collection.subscribe((data) => received.push(data));
    await complete(pending[0]);
    collection.setCombineSources(false);
    assert.isFalse(collection.combineSources);
    assert.isUndefined(received[received.length - 1].combineSources);
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it.each([true, false])(
    "discards an older response (latest completes first: %s)",
    async (latestFirst) => {
      vi.useFakeTimers();
      const { collection, pending } = createCollection();
      const received: EnergyData[] = [];
      const unsub = collection.subscribe((data) => received.push(data));
      collection.setPeriod(
        new Date("2026-02-01T00:00:00Z"),
        new Date("2026-02-28T23:59:59Z")
      );
      const refresh = collection.refresh();
      const [older, latest] = pending;
      await complete(latestFirst ? latest : older);
      if (!latestFirst) {
        assert.equal(received.length, 0);
        assert.equal(collection.state, undefined);
      }
      await complete(latestFirst ? older : latest);
      await refresh;
      assert.equal(received.length, 1);
      assert.equal(
        collection.state?.start.getTime(),
        collection.start.getTime()
      );
      assert.strictEqual(received[0], collection.state);
      unsub();
      await vi.advanceTimersByTimeAsync(5000);
    }
  );

  it("invalidates a load when the selection changes before another refresh starts", async () => {
    vi.useFakeTimers();
    const { collection, pending } = createCollection();
    const received = vi.fn();
    const unsub = collection.subscribe(received);
    collection.setCompare(CompareMode.PREVIOUS);
    await complete(pending[0]);
    assert.equal(received.mock.calls.length, 0);
    assert.equal(collection.state, undefined);
    const refresh = collection.refresh();
    await complete(pending[1]);
    await refresh;
    assert.equal(collection.state?.compareMode, CompareMode.PREVIOUS);
    assert.equal(received.mock.calls.length, 1);
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it("distinguishes requests when navigating away and back to the same period", async () => {
    vi.useFakeTimers();
    const { collection, pending } = createCollection();
    const received = vi.fn();
    const unsub = collection.subscribe(received);
    const { start, end } = collection;
    collection.setPeriod(
      new Date("2026-02-01T00:00:00Z"),
      new Date("2026-02-28T23:59:59Z")
    );
    collection.setPeriod(start, end);
    const refresh = collection.refresh();
    await complete(pending[0]);
    assert.equal(received.mock.calls.length, 0);
    await complete(pending[1]);
    await refresh;
    assert.equal(received.mock.calls.length, 1);
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it("ignores obsolete failures but rejects failures for the current request", async () => {
    vi.useFakeTimers();
    const { collection, pending } = createCollection();
    const oldRefresh = collection.refresh();
    const oldResult = oldRefresh.then(
      () => "resolved",
      () => "rejected"
    );
    const latestRefresh = collection.refresh();
    const latestError = new Error("current load failed");
    const latestResult = latestRefresh.then(
      () => undefined,
      (error: unknown) => error
    );
    pending[0].reject(new Error("obsolete load failed"));
    assert.equal(await oldResult, "resolved");
    pending[1].reject(latestError);
    assert.strictEqual(await latestResult, latestError);
  });

  it.each(["period", "comparison"])(
    "retains loaded preferences when the %s changes during a refresh",
    async (selection) => {
      vi.useFakeTimers();
      const { collection, pending, callWS } = createCollection();
      const prefs = { ...EMPTY_PREFERENCES };
      let resolvePrefs!: (prefs: typeof EMPTY_PREFERENCES) => void;
      callWS.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePrefs = resolve;
          })
      );
      collection.clearPrefs();
      // View strategies await refresh before reading collection.prefs.
      const refresh = collection.refresh();
      if (selection === "period") {
        collection.setPeriod(
          new Date("2026-02-01T00:00:00Z"),
          new Date("2026-02-28T23:59:59Z")
        );
      } else {
        collection.setCompare(CompareMode.PREVIOUS);
      }
      resolvePrefs(prefs);
      await vi.advanceTimersByTimeAsync(0);
      await complete(pending[0]);
      await refresh;
      assert.strictEqual(collection.prefs, prefs);
      // The preferences remain usable, but the superseded data is discarded.
      assert.isUndefined(collection.state);
    }
  );

  it("replays relevant cached data while refreshing the same selection", async () => {
    vi.useFakeTimers();
    const { collection, pending } = createCollection();
    const unsub = collection.subscribe(() => undefined);
    await complete(pending[0]);
    const cachedData = collection.state;
    const refresh = collection.refresh();
    const received = vi.fn();
    const unsubSecond = collection.subscribe(received);
    await vi.advanceTimersByTimeAsync(0);
    assert.equal(received.mock.calls.length, 1);
    assert.strictEqual(received.mock.calls[0][0], cachedData);
    await complete(pending[1]);
    await refresh;
    assert.equal(received.mock.calls.length, 2);
    unsubSecond();
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it("does not replay obsolete cached data to a newly attached subscriber", async () => {
    vi.useFakeTimers();
    const { collection, pending } = createCollection();
    const unsub = collection.subscribe(() => undefined);
    await complete(pending[0]);
    collection.setPeriod(
      new Date("2026-02-01T00:00:00Z"),
      new Date("2026-02-28T23:59:59Z")
    );
    const refresh = collection.refresh();
    const received = vi.fn();
    const unsubSecond = collection.subscribe(received);
    await vi.advanceTimersByTimeAsync(0);
    assert.equal(received.mock.calls.length, 0);
    await complete(pending[1]);
    await refresh;
    assert.equal(received.mock.calls.length, 1);
    unsubSecond();
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it("consumes initial and reconnect failures and recovers on the next reconnect", async () => {
    vi.useFakeTimers();
    const { collection, pending, connection } = createCollection();
    const received = vi.fn();
    const unsub = collection.subscribe(received);
    const ready = vi
      .mocked(connection.addEventListener)
      .mock.calls.find(([event]) => event === "ready")![1];

    // Leave lifecycle promises unhandled by the test, just as the connection
    // does. Vitest reports an unhandled rejection if either failure escapes.
    pending[0].reject(new Error("initial load failed"));
    await vi.advanceTimersByTimeAsync(0);
    ready(connection, undefined);
    pending[1].reject(new Error("reconnect load failed"));
    await vi.advanceTimersByTimeAsync(0);
    assert.equal(received.mock.calls.length, 0);
    assert.isUndefined(collection.state);

    ready(connection, undefined);
    await complete(pending[2]);
    assert.equal(received.mock.calls.length, 1);
    assert.strictEqual(received.mock.calls[0][0], collection.state);
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it("guards reconnect refreshes and removes their listener on teardown", async () => {
    vi.useFakeTimers();
    const { collection, pending, connection } = createCollection();
    const received = vi.fn();
    const unsub = collection.subscribe(received);
    const addListener = vi.mocked(connection.addEventListener);
    const ready = addListener.mock.calls.find(
      ([event]) => event === "ready"
    )![1];
    ready(connection, undefined);
    await complete(pending[1]);
    await complete(pending[0]);
    assert.equal(received.mock.calls.length, 1);
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
    assert.equal(collection.state, undefined);
    assert.isTrue(
      vi
        .mocked(connection.removeEventListener)
        .mock.calls.some(
          ([event, listener]) => event === "ready" && listener === ready
        )
    );
  });

  it("discards responses after the last subscriber's grace period expires", async () => {
    vi.useFakeTimers();
    const { collection, pending } = createCollection();
    const unsub = collection.subscribe(() => undefined);
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
    await complete(pending[0]);
    assert.equal(collection.state, undefined);
    const received = vi.fn();
    const unsubSecond = collection.subscribe(received);
    await complete(pending[1]);
    assert.equal(received.mock.calls.length, 1);
    unsubSecond();
    await vi.advanceTimersByTimeAsync(5000);
  });

  it("keeps refreshes independent between collections", async () => {
    vi.useFakeTimers();
    const first = createCollection("energy_first");
    const second = createCollection("energy_second");
    const firstRefresh = first.collection.refresh();
    const secondRefresh = second.collection.refresh();
    await complete(first.pending[0]);
    await complete(second.pending[0]);
    await Promise.all([firstRefresh, secondRefresh]);
    assert.isDefined(first.collection.state);
    assert.isDefined(second.collection.state);
  });
});

describe("getEnergyDataCollection live day", () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  const createCollection = (
    key: string,
    preset?: string,
    midnightRollover = false
  ) => {
    const hass = createMockHass();
    hass.locale = energyPeriodLocale;
    hass.config = { ...hass.config, time_zone: "America/New_York" };
    const callWS = vi.fn(async (msg: { type: string }) => {
      if (msg.type === "energy/info") {
        return {
          cost_sensors: {},
          fixed_cost_sensors: {},
          solar_forecast_domains: [],
        };
      }
      throw new Error(`unexpected ${msg.type}`);
    });
    Object.assign(hass, {
      connection: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        connected: true,
      },
      callWS,
    });
    if (preset) {
      localStorage.setItem(
        getEnergyDefaultPeriodStorageKey(hass.panelUrl, key),
        preset
      );
    }
    return {
      collection: getEnergyDataCollection(hass.connection, {
        callWS: hass.callWS,
        entities: hass.entities,
        states: hass.states,
        locale: hass.locale,
        config: hass.config,
        panelUrl: hass.panelUrl,
        key,
        prefs: EMPTY_PREFERENCES,
        midnightRollover,
      }),
      callWS,
    };
  };

  const energyInfoFetches = (callWS: ReturnType<typeof vi.fn>) =>
    callWS.mock.calls.filter((call) => call[0].type === "energy/info");

  it("advances hour-0 yesterday to today at 01:00 and fetches the new day", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-20T00:30:00-04:00"));

    const { collection, callWS } = createCollection("energy_timer");
    const refresh = vi.spyOn(collection, "refresh");
    const unsub = collection.subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    refresh.mockClear();
    callWS.mockClear();

    assert.equal(
      collection.start.getTime(),
      energyPeriodDay(new Date(), -1).start.getTime()
    );

    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);

    assert.equal(
      collection.start.getTime(),
      energyPeriodDay(new Date()).start.getTime()
    );
    // Cards render EnergyData from the websocket store, not collection.start.
    // The 01:00 callback must refresh() so getEnergyData runs for today.
    assert.equal(refresh.mock.calls.length, 1);
    assert.equal(energyInfoFetches(callWS).length, 1);

    unsub();
  });

  it("catches up a stale live day on resubscribe", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-18T15:00:00-04:00"));

    const { collection, callWS } = createCollection("energy_catchup");
    const refresh = vi.spyOn(collection, "refresh");
    let unsub = collection.subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    refresh.mockClear();
    callWS.mockClear();

    unsub();
    vi.setSystemTime(new Date("2026-06-20T10:00:00-04:00"));
    unsub = collection.subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(0);

    assert.equal(
      collection.start.getTime(),
      energyPeriodDay(new Date()).start.getTime()
    );
    assert.equal(refresh.mock.calls.length, 1);
    assert.equal(energyInfoFetches(callWS).length, 1);

    unsub();
  });

  it("does not double-refresh on a cold subscribe after the unsub grace", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-18T15:00:00-04:00"));

    const { collection, callWS } = createCollection("energy_cold_refresh");
    const refresh = vi.spyOn(collection, "refresh");
    let unsub = collection.subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    unsub();
    await vi.advanceTimersByTimeAsync(5000);
    refresh.mockClear();
    callWS.mockClear();

    vi.setSystemTime(new Date("2026-06-20T10:00:00-04:00"));
    unsub = collection.subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(0);

    assert.equal(
      collection.start.getTime(),
      energyPeriodDay(new Date()).start.getTime()
    );
    // The library's first fetch is not collection.refresh(); this spy only
    // sees the extra refresh used during the unsub-grace re-subscribe.
    assert.equal(refresh.mock.calls.length, 0);
    assert.equal(energyInfoFetches(callWS).length, 1);

    unsub();
  });

  it("keeps a custom setPeriod range overnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-18T15:00:00-04:00"));

    const { collection } = createCollection("energy_custom_period");
    let unsub = collection.subscribe(() => undefined);
    const custom = energyPeriodDay(new Date(), -5);
    collection.setPeriod(custom.start, custom.end);
    unsub();

    vi.setSystemTime(new Date("2026-06-20T10:00:00-04:00"));
    unsub = collection.subscribe(() => undefined);

    assert.equal(collection.start.getTime(), custom.start.getTime());

    unsub();
  });

  it("does not advance the period after the last subscriber leaves", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-20T00:30:00-04:00"));

    const { collection } = createCollection("energy_unsub_timer");
    const unsub = collection.subscribe(() => undefined);
    const start = collection.start.getTime();
    unsub();

    vi.advanceTimersByTime(48 * 60 * 60 * 1000);

    assert.equal(collection.start.getTime(), start);
  });

  it("does not roll a remembered week preset over to today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-18T15:00:00-04:00"));

    const { collection } = createCollection("energy_week_stored", "this_week");
    const weekStart = collection.start.getTime();
    const unsub = collection.subscribe(() => undefined);

    vi.setSystemTime(new Date("2026-06-20T10:00:00-04:00"));
    vi.advanceTimersByTime(48 * 60 * 60 * 1000);

    assert.equal(collection.start.getTime(), weekStart);

    unsub();
  });

  it("does not roll a remembered week preset over to today with midnightRollover", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-18T15:00:00-04:00"));

    const { collection } = createCollection(
      "energy_week_stored_now",
      "this_week",
      true
    );
    const weekStart = collection.start.getTime();
    const unsub = collection.subscribe(() => undefined);

    vi.setSystemTime(new Date("2026-06-20T10:00:00-04:00"));
    vi.advanceTimersByTime(48 * 60 * 60 * 1000);

    assert.equal(collection.start.getTime(), weekStart);

    unsub();
  });
});

describe("getEnergyDataCollection statistics range", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const requestStatistics = async (key: string, start: Date, end: Date) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-28T12:00:00Z"));
    const hass = createMockHass();
    hass.locale = { ...energyPeriodLocale, time_zone: TimeZone.local };
    hass.config = { ...hass.config, time_zone: "Europe/Sofia" };
    const callWS = vi.fn(async (msg: Record<string, unknown>) => {
      switch (msg.type) {
        case "energy/info":
          return {
            cost_sensors: {},
            fixed_cost_sensors: {},
            solar_forecast_domains: [],
          };
        case "recorder/get_statistics_metadata":
          return [];
        case "recorder/statistics_during_period":
          return {};
      }
      throw new Error(`unexpected ${msg.type}`);
    });
    Object.assign(hass, {
      connection: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        connected: true,
      },
      callWS,
    });
    const collection = getEnergyDataCollection(hass.connection, {
      callWS: hass.callWS,
      entities: hass.entities,
      states: hass.states,
      locale: hass.locale,
      config: hass.config,
      panelUrl: hass.panelUrl,
      key,
      prefs: {
        ...EMPTY_PREFERENCES,
        sources: [
          {
            resource: "electricity",
            type: "production",
            stat_energy_from: "sensor.solar_energy",
            config_entry_solar_forecast: null,
          },
        ],
      },
    });
    collection.setPeriod(start, end);
    await collection.refresh();
    return callWS.mock.calls
      .map(([msg]) => msg)
      .find((msg) => msg.type === "recorder/statistics_during_period");
  };

  it("requests the picked days in the server time zone", async () => {
    const request = await requestStatistics(
      "energy_range_days",
      new Date(2026, 8, 18),
      endOfDay(new Date(2026, 8, 21))
    );
    assert.deepInclude(request, {
      period: "day",
      start_time: "2026-09-17T21:00:00.000Z",
      end_time: "2026-09-21T20:59:59.999Z",
    });
  });

  it("keeps hourly requests in the browser time zone", async () => {
    const start = new Date(2026, 8, 18);
    const end = endOfDay(start);
    const request = await requestStatistics("energy_range_hours", start, end);
    assert.deepInclude(request, {
      period: "hour",
      start_time: start.toISOString(),
      end_time: end.toISOString(),
    });
  });
});

describe("getEnergyDataCollection gas energy unit", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const gasMetadata = (
    statisticId: string,
    unit: string
  ): StatisticsMetaData => ({
    statistic_id: statisticId,
    source: "test",
    name: null,
    statistics_unit_of_measurement: unit,
    unit_class: "energy",
    mean_type: StatisticMeanType.NONE,
    has_sum: true,
  });

  const loadGasData = async (
    key: string,
    gasUnits: Record<string, string>,
    compare?: CompareMode,
    deviceStatIds: string[] = [],
    otherSources: EnergySource[] = []
  ) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-28T12:00:00Z"));
    const hass = createMockHass();
    hass.locale = { ...energyPeriodLocale, time_zone: TimeZone.local };
    const statisticIds = Object.keys(gasUnits);
    const callWS = vi.fn(async (msg: Record<string, unknown>) => {
      switch (msg.type) {
        case "energy/info":
          return {
            cost_sensors: {},
            fixed_cost_sensors: {},
            solar_forecast_domains: [],
          };
        case "recorder/get_statistics_metadata":
          return statisticIds.map((id) => gasMetadata(id, gasUnits[id]));
        case "recorder/statistics_during_period":
          return {};
      }
      throw new Error(`unexpected ${msg.type}`);
    });
    Object.assign(hass, {
      connection: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        connected: true,
      },
      callWS,
    });
    const collection = getEnergyDataCollection(hass.connection, {
      callWS: hass.callWS,
      entities: hass.entities,
      states: hass.states,
      locale: hass.locale,
      config: hass.config,
      panelUrl: hass.panelUrl,
      key,
      prefs: {
        ...EMPTY_PREFERENCES,
        devices: deviceStatIds.map((id) => ({
          resource: "electricity" as const,
          stat_consumption: id,
        })),
        sources: [
          ...statisticIds.map((id) => ({
            resource: "gas" as const,
            type: "meter" as const,
            stat_energy_from: id,
            stat_cost: null,
            entity_energy_price: null,
            number_energy_price: null,
          })),
          ...otherSources,
        ],
      },
    });
    collection.setPeriod(
      new Date(2026, 8, 18),
      endOfDay(new Date(2026, 8, 21))
    );
    if (compare) {
      collection.setCompare(compare);
    }
    await collection.refresh();
    const energyRequests = callWS.mock.calls
      .map(([msg]) => msg)
      .filter((msg) => msg.type === "recorder/statistics_during_period");
    return { data: collection.state, energyRequests };
  };

  it("shows therm gas in therms and requests it in therms", async () => {
    const { data, energyRequests } = await loadGasData("energy_gas_thm", {
      "integration:gas": "thm",
    });
    assert.equal(data?.units.gas, "thm");
    const thermRequest = energyRequests.find(
      (msg) => (msg.units as { energy?: string }).energy === "thm"
    );
    assert.deepEqual(thermRequest?.statistic_ids, ["integration:gas"]);
  });

  it("shows gas in the unit of its sources for any energy unit", async () => {
    const { data, energyRequests } = await loadGasData("energy_gas_gj", {
      "integration:gas_a": "GJ",
      "integration:gas_b": "GJ",
    });
    assert.equal(data?.units.gas, "GJ");
    const request = energyRequests.find(
      (msg) => (msg.units as { energy?: string }).energy === "GJ"
    );
    assert.sameMembers(request?.statistic_ids as string[], [
      "integration:gas_a",
      "integration:gas_b",
    ]);
  });

  it("falls back to kWh when gas sources use different energy units", async () => {
    const { data } = await loadGasData("energy_gas_gj_mwh", {
      "integration:gas_a": "GJ",
      "integration:gas_b": "MWh",
    });
    assert.equal(data?.units.gas, "kWh");
  });

  it("keeps other energy gas in kWh", async () => {
    const { data, energyRequests } = await loadGasData("energy_gas_kwh", {
      "integration:gas": "kWh",
    });
    assert.equal(data?.units.gas, "kWh");
    assert.isUndefined(
      energyRequests.find(
        (msg) => (msg.units as { energy?: string }).energy === "thm"
      )
    );
  });

  it("falls back to kWh when gas sources mix therms and another unit", async () => {
    const { data, energyRequests } = await loadGasData("energy_gas_mixed", {
      "integration:gas_a": "thm",
      "integration:gas_b": "kWh",
    });
    assert.equal(data?.units.gas, "kWh");
    assert.isUndefined(
      energyRequests.find(
        (msg) => (msg.units as { energy?: string }).energy === "thm"
      )
    );
  });

  it("keeps kWh when a therm gas statistic is also an individual device", async () => {
    const { data, energyRequests } = await loadGasData(
      "energy_gas_device",
      { "integration:gas": "thm" },
      undefined,
      ["integration:gas"]
    );
    assert.equal(data?.units.gas, "kWh");
    assert.isUndefined(
      energyRequests.find(
        (msg) => (msg.units as { energy?: string }).energy === "thm"
      )
    );
  });

  const sharedSources: Record<string, EnergySource> = {
    heat: {
      resource: "heat",
      type: "meter",
      stat_energy_from: "integration:gas",
    },
    grid: {
      resource: "electricity",
      type: "meter",
      stat_energy_from: "integration:gas",
      stat_energy_to: null,
      stat_cost: null,
      entity_energy_price: null,
      number_energy_price: null,
      stat_compensation: null,
      entity_energy_price_export: null,
      number_energy_price_export: null,
    },
    solar: {
      resource: "electricity",
      type: "production",
      stat_energy_from: "integration:gas",
      config_entry_solar_forecast: null,
    },
    battery: {
      resource: "electricity",
      type: "storage",
      stat_energy_from: "integration:gas",
      stat_energy_to: "integration:other",
    },
  };

  Object.entries(sharedSources).forEach(([name, source]) => {
    it(`keeps kWh when a therm gas statistic is also a ${name} statistic`, async () => {
      const { data, energyRequests } = await loadGasData(
        `energy_gas_shared_${name}`,
        { "integration:gas": "thm" },
        undefined,
        [],
        [source]
      );
      assert.equal(data?.units.gas, "kWh");
      assert.isUndefined(
        energyRequests.find(
          (msg) => (msg.units as { energy?: string }).energy === "thm"
        )
      );
    });
  });

  it("also requests therm gas in therms for the compare period", async () => {
    const { energyRequests } = await loadGasData(
      "energy_gas_thm_compare",
      { "integration:gas": "thm" },
      CompareMode.PREVIOUS
    );
    const thermRequests = energyRequests.filter(
      (msg) => (msg.units as { energy?: string }).energy === "thm"
    );
    assert.equal(thermRequests.length, 2);
  });
});

describe("getEnergyDefaultPeriodStorageKey", () => {
  it("uses an explicit collection key", () => {
    assert.equal(
      getEnergyDefaultPeriodStorageKey("energy", "energy_dashboard"),
      "energy-default-period-_energy_dashboard"
    );
  });

  it("scopes to the panel when no collection key is given", () => {
    assert.equal(
      getEnergyDefaultPeriodStorageKey("my-dashboard"),
      "energy-default-period-_energy_my-dashboard"
    );
  });

  it("falls back to the global key without a panel url", () => {
    assert.equal(
      getEnergyDefaultPeriodStorageKey(""),
      "energy-default-period-_energy"
    );
  });

  it("rejects a collection key with the wrong prefix", () => {
    assert.throws(() => getEnergyDefaultPeriodStorageKey("", "dashboard"));
  });
});

describe("computeEnergyLabel", () => {
  const ENTITY_ID = "sensor.washer_energy";

  const createEntry = (
    entry: Partial<EntityRegistryDisplayEntry>
  ): EntityRegistryDisplayEntry =>
    ({
      entity_id: ENTITY_ID,
      labels: [],
      ...entry,
    }) as EntityRegistryDisplayEntry;

  const createDevice = (
    device: Partial<DeviceRegistryEntry>
  ): DeviceRegistryEntry =>
    ({ id: "device1", name_by_user: null, ...device }) as DeviceRegistryEntry;

  const createHass = (
    friendlyName: string,
    entry?: Partial<EntityRegistryDisplayEntry>,
    device?: Partial<DeviceRegistryEntry>
  ) =>
    createMockHass(
      {
        [ENTITY_ID]: createMockEntityState(ENTITY_ID, "1", {
          friendly_name: friendlyName,
        }),
      },
      {
        entities: entry ? { [ENTITY_ID]: createEntry(entry) } : {},
        devices: device ? { device1: createDevice(device) } : {},
      }
    );

  it("uses the device name without the entity name", () => {
    const hass = createHass(
      "Washer Energy",
      { name: "Energy", device_id: "device1" },
      { name: "Washer" }
    );

    assert.equal(
      computeEnergyLabel(hass.states, hass.formatEntityName, ENTITY_ID),
      "Washer"
    );
  });

  it("prefixes a sub-device with its parent device", () => {
    const hass = createMockHass(
      {
        [ENTITY_ID]: createMockEntityState(ENTITY_ID, "1", {
          friendly_name: "Shelly EM Channel 1 Energy",
        }),
      },
      {
        entities: {
          [ENTITY_ID]: createEntry({ name: "Energy", device_id: "channel1" }),
        },
        devices: {
          shelly: createDevice({ id: "shelly", name: "Shelly EM" }),
          channel1: createDevice({
            id: "channel1",
            name: "Channel 1",
            parent_device_id: "shelly",
            next_name_part: "parent_device",
          }),
        },
      }
    );

    assert.equal(
      computeEnergyLabel(hass.states, hass.formatEntityName, ENTITY_ID),
      "Shelly EM Channel 1"
    );
  });

  it("uses the entity name when the entity has no device", () => {
    const hass = createHass("Washer Energy", { name: "Washer Energy" });

    assert.equal(
      computeEnergyLabel(hass.states, hass.formatEntityName, ENTITY_ID),
      "Washer Energy"
    );
  });

  it("uses the device name alone when the entity has no name of its own", () => {
    const hass = createHass(
      "Washer",
      { device_id: "device1", next_name_part: "device" },
      { name: "Washer" }
    );

    assert.equal(
      computeEnergyLabel(hass.states, hass.formatEntityName, ENTITY_ID),
      "Washer"
    );
  });

  it("keeps a name set by the user", () => {
    const hass = createHass(
      "Washer Energy",
      { name: "Energy", device_id: "device1" },
      { name: "Washer" }
    );

    assert.equal(
      computeEnergyLabel(
        hass.states,
        hass.formatEntityName,
        ENTITY_ID,
        undefined,
        "Laundry"
      ),
      "Laundry"
    );
  });

  it("ignores an empty name", () => {
    const hass = createHass(
      "Washer Energy",
      { name: "Energy", device_id: "device1" },
      { name: "Washer" }
    );

    assert.equal(
      computeEnergyLabel(
        hass.states,
        hass.formatEntityName,
        ENTITY_ID,
        undefined,
        ""
      ),
      "Washer"
    );
  });

  it("falls back to the friendly name for an entity outside the registry", () => {
    const hass = createHass("Washer Energy");

    assert.equal(
      computeEnergyLabel(hass.states, hass.formatEntityName, ENTITY_ID),
      "Washer Energy"
    );
  });

  it("uses the statistic metadata name when there is no entity", () => {
    const hass = createMockHass();

    assert.equal(
      computeEnergyLabel(hass.states, hass.formatEntityName, "external:solar", {
        statistic_id: "external:solar",
        name: "Solar production",
      } as StatisticsMetaData),
      "Solar production"
    );
  });

  it("falls back to the statistic id when there is nothing to name it with", () => {
    const hass = createMockHass();

    assert.equal(
      computeEnergyLabel(hass.states, hass.formatEntityName, "external:solar"),
      "external:solar"
    );
  });
});

describe("computeEnergyDeviceLabels", () => {
  const DEVICES: DeviceConsumptionEnergyPreference[] = [
    {
      resource: "electricity",
      stat_consumption: "sensor.washer_energy",
      stat_rate: "sensor.washer_power",
    },
    {
      resource: "electricity",
      stat_consumption: "sensor.heater_energy",
      name: "Heater",
    },
  ];

  const hass = createMockHass({
    "sensor.washer_energy": createMockEntityState("sensor.washer_energy", "1", {
      friendly_name: "Washer Energy",
    }),
    "sensor.washer_power": createMockEntityState("sensor.washer_power", "5", {
      friendly_name: "Washer Power",
    }),
  });

  it("keys labels by the consumption statistic", () => {
    assert.deepEqual(
      computeEnergyDeviceLabels(hass.states, hass.formatEntityName, DEVICES),
      {
        "sensor.washer_energy": "Washer Energy",
        "sensor.heater_energy": "Heater",
      }
    );
  });

  it("keys labels by the rate statistic, skipping devices without one", () => {
    assert.deepEqual(
      computeEnergyDeviceLabels(
        hass.states,
        hass.formatEntityName,
        DEVICES,
        undefined,
        "stat_rate"
      ),
      { "sensor.washer_power": "Washer Power" }
    );
  });

  describe("devices that share a device", () => {
    const PANEL_STATES = {
      "sensor.panel_kitchen_energy": createMockEntityState(
        "sensor.panel_kitchen_energy",
        "1",
        { friendly_name: "Panel Kitchen energy" }
      ),
      "sensor.panel_kitchen_power": createMockEntityState(
        "sensor.panel_kitchen_power",
        "5",
        { friendly_name: "Panel Kitchen power" }
      ),
      "sensor.panel_laundry_energy": createMockEntityState(
        "sensor.panel_laundry_energy",
        "1",
        { friendly_name: "Panel Laundry energy" }
      ),
      "sensor.panel_laundry_power": createMockEntityState(
        "sensor.panel_laundry_power",
        "5",
        { friendly_name: "Panel Laundry power" }
      ),
      "sensor.boiler_energy": createMockEntityState(
        "sensor.boiler_energy",
        "1",
        { friendly_name: "Boiler energy" }
      ),
    };

    const createEntry = (entityId: string, name: string, deviceId: string) =>
      ({
        entity_id: entityId,
        labels: [],
        name,
        device_id: deviceId,
      }) as unknown as EntityRegistryDisplayEntry;

    const panelHass = createMockHass(PANEL_STATES, {
      entities: {
        "sensor.panel_kitchen_energy": createEntry(
          "sensor.panel_kitchen_energy",
          "Kitchen",
          "panel"
        ),
        "sensor.panel_kitchen_power": createEntry(
          "sensor.panel_kitchen_power",
          "Kitchen power",
          "panel"
        ),
        "sensor.panel_laundry_energy": createEntry(
          "sensor.panel_laundry_energy",
          "Laundry",
          "panel"
        ),
        "sensor.panel_laundry_power": createEntry(
          "sensor.panel_laundry_power",
          "Laundry power",
          "panel"
        ),
        "sensor.boiler_energy": createEntry(
          "sensor.boiler_energy",
          "Energy",
          "boiler"
        ),
      },
      devices: {
        panel: { id: "panel", name: "Panel", name_by_user: null },
        boiler: { id: "boiler", name: "Boiler", name_by_user: null },
      } as unknown as Record<string, DeviceRegistryEntry>,
    });

    it("adds the entity name to devices sharing a device", () => {
      assert.deepEqual(
        computeEnergyDeviceLabels(
          panelHass.states,
          panelHass.formatEntityName,
          [
            {
              resource: "electricity",
              stat_consumption: "sensor.panel_kitchen_energy",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.panel_laundry_energy",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.boiler_energy",
            },
          ]
        ),
        {
          "sensor.panel_kitchen_energy": "Panel Kitchen",
          "sensor.panel_laundry_energy": "Panel Laundry",
          "sensor.boiler_energy": "Boiler",
        }
      );
    });

    it("leaves a device alone once its sibling is named by the user", () => {
      assert.deepEqual(
        computeEnergyDeviceLabels(
          panelHass.states,
          panelHass.formatEntityName,
          [
            {
              resource: "electricity",
              stat_consumption: "sensor.panel_kitchen_energy",
              name: "Kitchen",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.panel_laundry_energy",
            },
          ]
        ),
        {
          "sensor.panel_kitchen_energy": "Kitchen",
          "sensor.panel_laundry_energy": "Panel",
        }
      );
    });

    it("gives way to a user name that collides with the device name", () => {
      assert.deepEqual(
        computeEnergyDeviceLabels(
          panelHass.states,
          panelHass.formatEntityName,
          [
            {
              resource: "electricity",
              stat_consumption: "sensor.panel_kitchen_energy",
              name: "Panel",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.panel_laundry_energy",
            },
          ]
        ),
        {
          "sensor.panel_kitchen_energy": "Panel",
          "sensor.panel_laundry_energy": "Panel Laundry",
        }
      );
    });

    it("tells apart the rate statistics of one device", () => {
      assert.deepEqual(
        computeEnergyDeviceLabels(
          panelHass.states,
          panelHass.formatEntityName,
          [
            {
              resource: "electricity",
              stat_consumption: "sensor.panel_kitchen_energy",
              stat_rate: "sensor.panel_kitchen_power",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.panel_laundry_energy",
              stat_rate: "sensor.panel_laundry_power",
            },
          ],
          undefined,
          "stat_rate"
        ),
        {
          "sensor.panel_kitchen_power": "Panel Kitchen power",
          "sensor.panel_laundry_power": "Panel Laundry power",
        }
      );
    });
  });

  describe("devices that share a name", () => {
    const LIGHT_STATES = {
      "sensor.hall_light_energy": createMockEntityState(
        "sensor.hall_light_energy",
        "1",
        { friendly_name: "Ceiling light Energy" }
      ),
      "sensor.stairs_light_energy": createMockEntityState(
        "sensor.stairs_light_energy",
        "1",
        { friendly_name: "Ceiling light Energy" }
      ),
      "sensor.hall_light_total": createMockEntityState(
        "sensor.hall_light_total",
        "1",
        { friendly_name: "Ceiling light Total energy" }
      ),
    };

    const lightHass = createMockHass(LIGHT_STATES, {
      entities: {
        "sensor.hall_light_energy": {
          entity_id: "sensor.hall_light_energy",
          labels: [],
          name: "Energy",
          device_id: "hall",
        },
        "sensor.stairs_light_energy": {
          entity_id: "sensor.stairs_light_energy",
          labels: [],
          name: "Energy",
          device_id: "stairs",
        },
        "sensor.hall_light_total": {
          entity_id: "sensor.hall_light_total",
          labels: [],
          name: "Total energy",
          device_id: "hall",
        },
      } as unknown as Record<string, EntityRegistryDisplayEntry>,
      devices: {
        hall: { id: "hall", name: "Ceiling light", name_by_user: null },
        stairs: { id: "stairs", name: "Ceiling light", name_by_user: null },
      } as unknown as Record<string, DeviceRegistryEntry>,
    });

    it("leaves devices that only share a name alone", () => {
      assert.deepEqual(
        computeEnergyDeviceLabels(
          lightHass.states,
          lightHass.formatEntityName,
          [
            {
              resource: "electricity",
              stat_consumption: "sensor.hall_light_energy",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.stairs_light_energy",
            },
          ]
        ),
        {
          "sensor.hall_light_energy": "Ceiling light",
          "sensor.stairs_light_energy": "Ceiling light",
        }
      );
    });

    it("adds the entity names when one of them has several meters", () => {
      assert.deepEqual(
        computeEnergyDeviceLabels(
          lightHass.states,
          lightHass.formatEntityName,
          [
            {
              resource: "electricity",
              stat_consumption: "sensor.hall_light_energy",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.stairs_light_energy",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.hall_light_total",
            },
          ]
        ),
        {
          "sensor.hall_light_energy": "Ceiling light Energy",
          "sensor.stairs_light_energy": "Ceiling light Energy",
          "sensor.hall_light_total": "Ceiling light Total energy",
        }
      );
    });

    it("adds the entity names when a custom name takes the same label", () => {
      assert.deepEqual(
        computeEnergyDeviceLabels(
          lightHass.states,
          lightHass.formatEntityName,
          [
            {
              resource: "electricity",
              stat_consumption: "sensor.hall_light_energy",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.stairs_light_energy",
            },
            {
              resource: "electricity",
              stat_consumption: "sensor.hall_light_total",
              name: "Ceiling light",
            },
          ]
        ),
        {
          "sensor.hall_light_energy": "Ceiling light Energy",
          "sensor.stairs_light_energy": "Ceiling light Energy",
          "sensor.hall_light_total": "Ceiling light",
        }
      );
    });
  });
});

describe("computeConsumptionData with a home meter", () => {
  const summed: EnergySumData = {
    from_grid: { 1: 4, 2: 4, 3: 4 },
    solar: { 1: 3, 2: 3, 3: 3 },
    home: { 1: 9, 2: 0 },
    total: { from_grid: 12, solar: 9, home: 9 },
    timestamps: [1, 2, 3],
  };
  const { home: _home, ...withoutHome } = summed;
  const baseline = computeConsumptionData(withoutHome, undefined).consumption;
  const { consumption } = computeConsumptionData(summed, undefined);

  it("uses the home reading as used_total", () => {
    assert.equal(consumption.used_total[1], 9);
  });

  it("keeps a real zero reading", () => {
    assert.equal(consumption.used_total[2], 0);
  });

  it("falls back to the calculated value when a bucket has no reading", () => {
    assert.equal(consumption.used_total[3], baseline.used_total[3]);
    assert.equal(consumption.used_grid[3], baseline.used_grid[3]);
  });

  it("never changes the measured grid value", () => {
    assert.equal(consumption.used_grid[1], baseline.used_grid[1]);
  });
});

describe("getReferencedStatisticIds fixed costs", () => {
  const fixedCost = (
    id: string,
    resource: FixedCostEnergyPreference["resource"]
  ): FixedCostEnergyPreference => ({
    id,
    resource,
    name: id,
    number_amount: 1,
    entity_amount: null,
    period: "day",
  });
  const prefs: EnergyPreferences = {
    ...EMPTY_PREFERENCES,
    fixed_costs: [
      fixedCost("grid", "electricity"),
      fixedCost("gas", "gas"),
      fixedCost("water", "water"),
      fixedCost("not_set_up", "electricity"),
    ],
  };
  const info = {
    cost_sensors: {},
    fixed_cost_sensors: {
      grid: "sensor.grid_fixed_cost",
      gas: "sensor.gas_fixed_cost",
      water: "sensor.water_fixed_cost",
    },
    solar_forecast_domains: [],
  };

  it("fetches each fixed cost with the statistics of its type", () => {
    assert.deepEqual(
      getReferencedStatisticIds(prefs, info, ["electricity", "gas"]),
      ["sensor.grid_fixed_cost", "sensor.gas_fixed_cost"]
    );
    assert.deepEqual(getReferencedStatisticIds(prefs, info, ["water"]), [
      "sensor.water_fixed_cost",
    ]);
  });
});

describe("heat statistics", () => {
  it("does not request unused heat power statistics alongside displayed rates", () => {
    const prefs: EnergyPreferences = {
      ...EMPTY_PREFERENCES,
      sources: [
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "sensor.heat",
          stat_rate: "sensor.heat_power",
        },
        {
          resource: "gas",
          type: "meter",
          stat_energy_from: "sensor.gas",
          stat_rate: "sensor.gas_flow",
          stat_cost: null,
          entity_energy_price: null,
          number_energy_price: null,
        },
        {
          resource: "water",
          type: "meter",
          stat_energy_from: "sensor.water",
          stat_rate: "sensor.water_flow",
          stat_cost: null,
          entity_energy_price: null,
          number_energy_price: null,
        },
        {
          resource: "electricity",
          type: "production",
          stat_energy_from: "sensor.solar",
          stat_rate: "sensor.solar_power",
          config_entry_solar_forecast: null,
        },
      ],
    };

    assert.deepEqual(getReferencedStatisticIdsPower(prefs), [
      "sensor.gas_flow",
      "sensor.water_flow",
      "sensor.solar_power",
    ]);
    assert.deepEqual(
      getReferencedStatisticIdsPower({
        ...prefs,
        sources: [prefs.sources[0]],
      }),
      []
    );
  });

  it("sums mixed-unit heat sources without counting devices or electricity", () => {
    const prefs: EnergyPreferences = {
      ...EMPTY_PREFERENCES,
      sources: [
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "sensor.heat",
          stat_rate: "sensor.heat_power",
        },
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "sensor.heat_2",
          stat_rate: "sensor.heat_power_2",
        },
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "sensor.missing",
          stat_rate: "sensor.missing_power",
        },
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "sensor.no_power",
        },
        {
          resource: "electricity",
          type: "home",
          stat_energy_to: "sensor.electricity",
          stat_rate: "sensor.electricity_power",
        },
      ],
      devices: [
        {
          resource: "heat",
          stat_consumption: "sensor.radiator",
          stat_rate: "sensor.radiator_power",
        },
      ],
    };
    assert.strictEqual(
      computeTotalPower("heat", prefs, {
        "sensor.heat_power": createMockEntityState("sensor.heat_power", "2.5", {
          unit_of_measurement: "kW",
        }),
        "sensor.heat_power_2": createMockEntityState(
          "sensor.heat_power_2",
          "500",
          { unit_of_measurement: "W" }
        ),
        "sensor.electricity_power": createMockEntityState(
          "sensor.electricity_power",
          "1000",
          { unit_of_measurement: "W" }
        ),
        "sensor.radiator_power": createMockEntityState(
          "sensor.radiator_power",
          "2000",
          { unit_of_measurement: "W" }
        ),
      }),
      3000
    );
  });

  it("converts BTU/h heat power sensors to watts", () => {
    const prefs: EnergyPreferences = {
      ...EMPTY_PREFERENCES,
      sources: [
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "sensor.heat",
          stat_rate: "sensor.heat_power",
        },
      ],
    };
    assert.closeTo(
      computeTotalPower("heat", prefs, {
        "sensor.heat_power": createMockEntityState(
          "sensor.heat_power",
          "10000",
          { unit_of_measurement: "BTU/h" }
        ),
      }),
      2930.7107,
      0.001
    );
  });

  it("requests consumption and configured or generated costs for heat", () => {
    const prefs: EnergyPreferences = {
      ...EMPTY_PREFERENCES,
      sources: [
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "sensor.heat",
          number_energy_price: 0.5,
        },
        {
          resource: "heat",
          type: "meter",
          stat_energy_from: "district:heat",
          stat_cost: "district:cost",
        },
        {
          resource: "electricity",
          type: "production",
          stat_energy_from: "sensor.solar",
          config_entry_solar_forecast: null,
        },
      ],
    };
    const ids = getReferencedStatisticIds(
      prefs,
      {
        cost_sensors: { "sensor.heat": "sensor.heat_cost" },
        fixed_cost_sensors: {},
        solar_forecast_domains: [],
      },
      ["heat"]
    );
    assert.deepEqual(ids, [
      "sensor.heat",
      "sensor.heat_cost",
      "district:heat",
      "district:cost",
    ]);
    assert.lengthOf(energySourcesByType(prefs).heat!, 2);
  });

  it("fetches heat in kWh for both periods with cost metadata", async () => {
    const hass = createMockHass();
    const requests: Record<string, unknown>[] = [];
    const metadataIds: string[] = [];
    const callWS = vi.fn(async (msg: Record<string, unknown>) => {
      if (msg.type === "energy/info") {
        return {
          cost_sensors: { "sensor.heat": "sensor.heat_cost" },
          fixed_cost_sensors: {},
          solar_forecast_domains: [],
        };
      }
      if (msg.type === "recorder/get_statistics_metadata") {
        metadataIds.push(...(msg.statistic_ids as string[]));
        return (msg.statistic_ids as string[]).map((id) => ({
          statistic_id: id,
          source: "test",
          name: null,
          statistics_unit_of_measurement: id === "sensor.heat" ? "GJ" : "EUR",
          unit_class: id === "sensor.heat" ? "energy" : null,
          mean_type: StatisticMeanType.NONE,
          has_sum: true,
        }));
      }
      if (msg.type === "recorder/statistics_during_period") {
        requests.push(msg);
        return {};
      }
      throw new Error(`unexpected ${msg.type}`);
    });
    Object.assign(hass, {
      connection: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        connected: true,
      },
      callWS,
    });
    const collection = getEnergyDataCollection(hass.connection, {
      callWS: hass.callWS,
      entities: hass.entities,
      states: hass.states,
      locale: hass.locale,
      config: hass.config,
      panelUrl: hass.panelUrl,
      key: "energy_heat_units",
      prefs: {
        ...EMPTY_PREFERENCES,
        sources: [
          {
            resource: "heat",
            type: "meter",
            stat_energy_from: "sensor.heat",
            number_energy_price: 0.5,
          },
        ],
      },
    });
    collection.setPeriod(
      new Date(2026, 8, 18),
      endOfDay(new Date(2026, 8, 18))
    );
    collection.setCompare(CompareMode.PREVIOUS);
    await collection.refresh();
    assert.includeMembers(metadataIds, ["sensor.heat", "sensor.heat_cost"]);
    assert.equal(collection.state?.units.heat, "kWh");
    assert.lengthOf(requests, 2);
    for (const request of requests) {
      assert.deepInclude(request.units, { energy: "kWh" });
      assert.includeMembers(request.statistic_ids as string[], [
        "sensor.heat",
        "sensor.heat_cost",
      ]);
    }
  });
});

describe("calculateGridNetCost", () => {
  const grid = (
    overrides: Partial<GridSourceTypeEnergyPreference>
  ): GridSourceTypeEnergyPreference => ({
    resource: "electricity",
    type: "meter",
    stat_energy_from: "sensor.import",
    stat_energy_to: "sensor.export",
    stat_cost: null,
    entity_energy_price: null,
    number_energy_price: null,
    stat_compensation: null,
    entity_energy_price_export: null,
    number_energy_price_export: null,
    ...overrides,
  });
  const series = (...changes: (number | null)[]) =>
    changes.map((change, i) => ({ start: i, end: i + 1, change }));
  const info = {
    cost_sensors: {
      "sensor.import": "sensor.import_cost",
      "sensor.export": "sensor.export_compensation",
    },
    fixed_cost_sensors: {},
    solar_forecast_domains: [],
  };

  it("subtracts export compensation from import cost", () => {
    assert.equal(
      calculateGridNetCost([grid({})], info, {
        "sensor.import": series(2, 3),
        "sensor.import_cost": series(1, 1.5),
        "sensor.export": series(4),
        "sensor.export_compensation": series(0.5),
      }),
      2
    );
  });

  it("prefers configured cost statistics over generated cost sensors", () => {
    assert.equal(
      calculateGridNetCost(
        [grid({ stat_cost: "sensor.my_cost", stat_energy_to: null })],
        info,
        {
          "sensor.import": series(2),
          "sensor.import_cost": series(9),
          "sensor.my_cost": series(1.25),
        }
      ),
      1.25
    );
  });

  it("returns undefined without cost statistics or period data", () => {
    assert.isUndefined(
      calculateGridNetCost(
        [grid({})],
        { ...info, cost_sensors: {} },
        {
          "sensor.import": series(2),
        }
      )
    );
    assert.isUndefined(
      calculateGridNetCost([grid({})], info, {
        "sensor.import": series(null),
        "sensor.import_cost": series(null),
      })
    );
  });
});

describe("calculateResourceCost", () => {
  const series = (...changes: (number | null)[]) =>
    changes.map((change, i) => ({ start: i, end: i + 1, change }));
  const gas = (stat_energy_from: string, stat_cost: string | null = null) => ({
    resource: "gas" as const,
    type: "meter" as const,
    stat_energy_from,
    stat_cost,
    entity_energy_price: null,
    number_energy_price: null,
  });
  const fixedCost: FixedCostEnergyPreference = {
    id: "standing",
    resource: "gas",
    name: "Standing charge",
    number_amount: 1,
    entity_amount: null,
    period: "day",
  };
  const info = {
    cost_sensors: { "sensor.gas_1": "sensor.gas_1_cost" },
    fixed_cost_sensors: { standing: "sensor.standing_cost" },
    solar_forecast_domains: [],
  };
  const stats = {
    "sensor.gas_1_cost": series(1, 2),
    "sensor.my_gas_cost": series(0.5),
    "sensor.standing_cost": series(0.25),
  };

  it("sums source costs and fixed costs of the type", () => {
    assert.equal(
      calculateResourceCost(
        "gas",
        {
          ...EMPTY_PREFERENCES,
          sources: [
            gas("sensor.gas_1"),
            gas("sensor.gas_2", "sensor.my_gas_cost"),
          ],
          fixed_costs: [fixedCost],
        },
        info,
        stats
      ),
      3.75
    );
  });

  it("ignores fixed costs without a source of the type", () => {
    assert.isUndefined(
      calculateResourceCost(
        "gas",
        { ...EMPTY_PREFERENCES, fixed_costs: [fixedCost] },
        info,
        stats
      )
    );
  });

  it("counts zero while the cost statistic has no data yet", () => {
    assert.equal(
      calculateResourceCost(
        "gas",
        { ...EMPTY_PREFERENCES, sources: [gas("sensor.gas_1")] },
        info,
        { "sensor.gas_1": series(2) }
      ),
      0
    );
  });

  it("returns undefined without a cost statistic", () => {
    assert.isUndefined(
      calculateResourceCost(
        "gas",
        { ...EMPTY_PREFERENCES, sources: [gas("sensor.gas_2")] },
        info,
        { "sensor.gas_2": series(2) }
      )
    );
  });
});

describe("backfillPowerStatsFromHourly", () => {
  const hourMs = 60 * 60 * 1000;
  const fiveMinMs = 5 * 60 * 1000;
  const baseStart = new Date("2026-06-20T00:00:00Z").getTime();

  const fiveMinRange = (fromHour: number, hours: number, mean: number) =>
    Array.from({ length: hours * 12 }, (_, idx) => {
      const start = baseStart + fromHour * hourMs + idx * fiveMinMs;
      return { start, end: start + fiveMinMs, mean };
    });

  const hourRange = (fromHour: number, hours: number, mean: number) =>
    Array.from({ length: hours }, (_, idx) => {
      const start = baseStart + (fromHour + idx) * hourMs;
      return { start, end: start + hourMs, mean };
    });

  it("expands pre-gap and all-hourly power fallback into 5-minute buckets when another sensor has 5-minute data", () => {
    const powerStats: Statistics = {
      "sensor.grid_power": fiveMinRange(0, 3, 1.5),
      "sensor.battery_power": fiveMinRange(2, 1, -0.5),
      "sensor.solar_power": [],
    };
    const powerStatsHour = {
      "sensor.grid_power": hourRange(0, 3, 1.5),
      "sensor.battery_power": hourRange(0, 3, 2),
      "sensor.solar_power": hourRange(0, 3, 3),
    };

    backfillPowerStatsFromHourly(
      ["sensor.grid_power", "sensor.battery_power", "sensor.solar_power"],
      powerStats,
      powerStatsHour
    );

    // Battery back-fills hours 0..2 at 5-minute resolution before its 5-minute data starts
    assert.lengthOf(powerStats["sensor.battery_power"], 36);
    assert.equal(powerStats["sensor.battery_power"][0].start, baseStart);
    assert.equal(
      powerStats["sensor.battery_power"][0].end,
      baseStart + fiveMinMs
    );
    assert.equal(powerStats["sensor.battery_power"][0].mean, 2);
    assert.equal(
      powerStats["sensor.battery_power"][23].end,
      baseStart + 2 * hourMs
    );
    assert.equal(powerStats["sensor.battery_power"][24].mean, -0.5);

    // Solar has no 5-minute data but aligns with the 5-minute grid timestamps
    assert.lengthOf(powerStats["sensor.solar_power"], 36);
    assert.deepEqual(
      powerStats["sensor.solar_power"].map((p) => p.start),
      powerStats["sensor.grid_power"].map((p) => p.start)
    );
  });

  it("fills partial hours right up to a mid-hour first 5-minute bucket", () => {
    const firstFiveMinStart = baseStart + 15 * fiveMinMs; // 01:15
    const powerStats = {
      "sensor.battery_power": [
        {
          start: firstFiveMinStart,
          end: firstFiveMinStart + fiveMinMs,
          mean: 1,
        },
      ],
    };

    backfillPowerStatsFromHourly(["sensor.battery_power"], powerStats, {
      "sensor.battery_power": hourRange(0, 2, 4),
    });

    // 12 buckets for 00:00..01:00 + 3 buckets for 01:00..01:15 + 1 existing bucket
    assert.lengthOf(powerStats["sensor.battery_power"], 16);
    assert.equal(powerStats["sensor.battery_power"][14].end, firstFiveMinStart);
  });

  it("keeps hourly resolution when no power sensor has 5-minute data", () => {
    const hourlyGrid = hourRange(0, 2, 1.2);
    const hourlyBattery = hourRange(0, 2, 0.8);
    const powerStats: Record<string, typeof hourlyGrid> = {};

    backfillPowerStatsFromHourly(
      ["sensor.grid_power", "sensor.battery_power"],
      powerStats,
      {
        "sensor.grid_power": hourlyGrid,
        "sensor.battery_power": hourlyBattery,
      }
    );

    assert.deepEqual(powerStats["sensor.grid_power"], hourlyGrid);
    assert.deepEqual(powerStats["sensor.battery_power"], hourlyBattery);
  });
});
