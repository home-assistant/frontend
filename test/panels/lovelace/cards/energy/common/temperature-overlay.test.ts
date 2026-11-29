import { assert, describe, it } from "vitest";
import { render } from "lit";
import { temperatureOverlaySeries } from "../../../../../../src/panels/lovelace/cards/energy/common/temperature-overlay";
import { getCommonOptions } from "../../../../../../src/panels/lovelace/cards/energy/common/energy-chart-options";
import { generateEnergyData } from "../../../../../fixtures/energy";
import { createMockHass } from "../../../../../fixtures/hass";
import { createMockComputedStyle } from "../../../../../fixtures/computed-style";
import { hex2rgb } from "../../../../../../src/common/color/convert-color";
import { rgbContrast } from "../../../../../../src/common/color/rgb";
import {
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../../../../../../src/data/translation";

const computedStyles = createMockComputedStyle();

describe("temperature overlays", () => {
  it("renders independent sensor means, gaps, and comparison values", () => {
    const base = generateEnergyData(1, { days: 1 });
    const start = Date.UTC(2024, 0, 2);
    const hour = 3600_000;
    const data = {
      ...base,
      start: new Date(start),
      end: new Date(start + 24 * hour),
      startCompare: new Date(start - 24 * hour),
      prefs: {
        ...base.prefs,
        temperature_sensors_electricity: [
          { entity_id: "sensor.outdoor" },
          { entity_id: "sensor.room" },
        ],
      },
      temperatureStats: {
        "sensor.outdoor": [
          { start, end: start + hour, mean: 0 },
          { start: start + 2 * hour, end: start + 3 * hour, mean: -2 },
        ],
        "sensor.room": [{ start, end: start + hour, mean: 21 }],
      },
      temperatureStatsCompare: {
        "sensor.outdoor": [
          { start: start - 24 * hour, end: start - 23 * hour, mean: 4 },
        ],
      },
    };
    const hass = createMockHass();
    const series = temperatureOverlaySeries(
      data,
      {},
      hass.formatEntityName,
      "electricity",
      computedStyles
    );
    assert.deepEqual(
      series.map((item) => item.id),
      [
        "temperature-sensor.outdoor",
        "compare-temperature-sensor.outdoor",
        "temperature-sensor.room",
      ]
    );
    assert.deepEqual(series[0].data, [
      [start + hour / 2, 0, start],
      [start + hour, null],
      [start + 2.5 * hour, -2, start + 2 * hour],
    ]);
    assert.deepEqual(series[1].data, [
      [start + hour / 2, 4, start - 24 * hour],
    ]);
    assert.equal(series[0].yAxisIndex, 1);
    assert.notEqual(series[0].color, series[2].color);
    assert.equal(series[0].color, series[1].color);
    for (const item of [series[0], series[2]]) {
      assert.isAtLeast(
        rgbContrast(hex2rgb(item.color as string), [255, 255, 255]),
        3
      );
    }
    const darkSeries = temperatureOverlaySeries(
      data,
      {},
      hass.formatEntityName,
      "electricity",
      createMockComputedStyle({ "--card-background-color": "#1c1c1c" })
    );
    for (const item of [darkSeries[0], darkSeries[2]]) {
      assert.isAtLeast(
        rgbContrast(hex2rgb(item.color as string), [28, 28, 28]),
        3
      );
    }
    const themed = temperatureOverlaySeries(
      data,
      {},
      hass.formatEntityName,
      "electricity",
      createMockComputedStyle({ "--graph-color-4": "#123abc" })
    );
    assert.equal(themed[0].color, "#123abc");
  });

  it("keeps a legend series when only comparison data is available", () => {
    const base = generateEnergyData(2, { days: 1 });
    const start = base.start.getTime();
    const data = {
      ...base,
      startCompare: new Date(start - 86400_000),
      prefs: {
        ...base.prefs,
        temperature_sensors_electricity: [{ entity_id: "sensor.outdoor" }],
      },
      temperatureStatsCompare: {
        "sensor.outdoor": [
          { start: start - 86400_000, end: start - 82800_000, mean: 4 },
        ],
      },
    };
    const series = temperatureOverlaySeries(
      data,
      {},
      createMockHass().formatEntityName,
      "electricity",
      computedStyles
    );
    assert.equal(series.length, 2);
    assert.deepEqual(series[0].data, []);
  });

  it("aligns monthly year-on-year means with the corresponding energy periods", () => {
    const base = generateEnergyData(1, { days: 1 });
    const timestamp = (year: number, month: number) =>
      new Date(year, month, 1).getTime();
    const data = {
      ...base,
      start: new Date(2025, 0, 1),
      end: new Date(2025, 11, 31, 23, 59, 59, 999),
      startCompare: new Date(2024, 0, 1),
      prefs: {
        ...base.prefs,
        temperature_sensors_electricity: [{ entity_id: "sensor.outdoor" }],
      },
      temperatureStats: {
        "sensor.outdoor": [
          { start: timestamp(2025, 0), end: timestamp(2025, 1), mean: 3 },
          { start: timestamp(2025, 1), end: timestamp(2025, 2), mean: 5 },
        ],
      },
      temperatureStatsCompare: {
        "sensor.outdoor": [
          { start: timestamp(2024, 0), end: timestamp(2024, 1), mean: 1 },
          { start: timestamp(2024, 1), end: timestamp(2024, 2), mean: 2 },
        ],
      },
    };
    const series = temperatureOverlaySeries(
      data,
      {},
      createMockHass().formatEntityName,
      "electricity",
      computedStyles
    );
    assert.deepEqual(series[0].data, [
      [timestamp(2025, 0), 3, timestamp(2025, 0)],
      [timestamp(2025, 1), 5, timestamp(2025, 1)],
    ]);
    assert.deepEqual(series[1].data, [
      [timestamp(2025, 0), 1, timestamp(2024, 0)],
      [timestamp(2025, 1), 2, timestamp(2024, 1)],
    ]);
    assert.equal(series[1].lineStyle?.type, "dashed");
  });

  it("adjusts theme colors that lack contrast against the card background", () => {
    const base = generateEnergyData(1, { days: 1 });
    const start = base.start.getTime();
    const data = {
      ...base,
      prefs: {
        ...base.prefs,
        temperature_sensors_gas: [{ entity_id: "sensor.outdoor" }],
      },
      temperatureStats: {
        "sensor.outdoor": [{ start, end: start + 3600_000, mean: 8 }],
      },
    };
    const hass = createMockHass();
    for (const [background, color] of [
      ["#ffffff", "#eeeeee"],
      ["#1c1c1c", "#080808"],
      ["#777777", "#777777"],
    ]) {
      const style = createMockComputedStyle({
        "--ha-card-background": background,
        "--card-background-color": "#ffffff",
        "--graph-color-4": color,
      });
      const [series] = temperatureOverlaySeries(
        data,
        {},
        hass.formatEntityName,
        "gas",
        style
      );
      assert.notEqual(series.color, color);
      assert.isAtLeast(
        rgbContrast(hex2rgb(series.color as string), hex2rgb(background)),
        3
      );
    }
  });

  it("uses the selected chart's sensors and custom names independently", () => {
    const base = generateEnergyData(1, { days: 1 });
    const start = base.start.getTime();
    const data = {
      ...base,
      prefs: {
        ...base.prefs,
        temperature_sensors_electricity: [
          { entity_id: "sensor.outdoor", name: "Outside electricity" },
          { entity_id: "sensor.room", name: "Living room" },
        ],
        temperature_sensors_gas: [
          { entity_id: "sensor.outdoor", name: "Outside gas" },
        ],
      },
      temperatureStats: {
        "sensor.outdoor": [{ start, end: start + 3600_000, mean: -5 }],
        "sensor.room": [{ start, end: start + 3600_000, mean: 20 }],
      },
    };
    const formatName = createMockHass().formatEntityName;
    const electricity = temperatureOverlaySeries(
      data,
      {},
      formatName,
      "electricity",
      computedStyles
    );
    const gas = temperatureOverlaySeries(
      data,
      {},
      formatName,
      "gas",
      computedStyles
    );
    assert.deepEqual(
      electricity.map((series) => series.name),
      ["Outside electricity", "Living room"]
    );
    assert.deepEqual(
      gas.map((series) => series.name),
      ["Outside gas"]
    );
    assert.deepEqual(
      gas.map((series) => series.id),
      ["temperature-sensor.outdoor"]
    );
    assert.isEmpty(
      temperatureOverlaySeries(
        { ...data, prefs: { ...data.prefs, temperature_sensors_gas: [] } },
        {},
        formatName,
        "gas",
        computedStyles
      )
    );
    assert.isEmpty(
      temperatureOverlaySeries(
        {
          ...data,
          prefs: { ...data.prefs, temperature_sensors_gas: undefined },
        },
        {},
        formatName,
        "gas",
        computedStyles
      )
    );
  });

  it("uses a separate temperature axis and formats zero temperatures in tooltips", () => {
    const hass = createMockHass();
    const start = new Date("2024-01-02T00:00:00Z");
    const options = getCommonOptions(
      start,
      new Date("2024-01-02T23:59:59Z"),
      hass.locale,
      hass.config,
      "kWh",
      undefined,
      undefined,
      undefined,
      false,
      1,
      undefined,
      "°F"
    );
    assert.isArray(options.yAxis);
    const tooltip = options.tooltip;
    assert(tooltip && !Array.isArray(tooltip));
    assert.isFunction(tooltip.formatter);
    if (typeof tooltip.formatter !== "function") {
      throw new Error("Missing formatter");
    }
    const content = tooltip.formatter([
      {
        seriesId: "energy",
        seriesName: "Energy",
        componentSubType: "bar",
        value: [start.getTime(), 2, start.getTime()],
        color: "red",
      },
      {
        seriesId: "temperature-sensor.room",
        seriesName: "Room",
        componentSubType: "line",
        value: [start.getTime(), 0, start.getTime()],
        color: "blue",
      },
    ]);
    const container = document.createElement("div");
    render(content, container);
    assert.include(container.textContent, "kWh");
    assert.include(container.textContent, "0\u00a0°F");

    const cleared = getCommonOptions(
      start,
      new Date("2024-01-02T23:59:59Z"),
      hass.locale,
      hass.config,
      "kWh",
      undefined,
      undefined,
      undefined,
      false,
      1,
      undefined,
      null
    );
    assert.isArray(cleared.yAxis);
    if (!Array.isArray(cleared.yAxis)) throw new Error("Missing axes");
    assert.isFalse(cleared.yAxis[1].show);
  });

  it("shows hourly ranges in both comparison sections when temperature lines come first", () => {
    const hass = createMockHass();
    const locale = {
      ...hass.locale,
      time_format: TimeFormat.twenty_four,
      time_zone: TimeZone.local,
    };
    const start = new Date("2025-01-02T00:00:00Z");
    const previous = new Date("2024-01-02T00:00:00Z");
    const options = getCommonOptions(
      start,
      new Date("2025-01-02T23:59:59Z"),
      locale,
      hass.config,
      "kWh",
      previous,
      new Date("2024-01-02T23:59:59Z"),
      undefined,
      false,
      1,
      undefined,
      "°C"
    );
    const tooltip = options.tooltip;
    assert(tooltip && !Array.isArray(tooltip));
    assert.isFunction(tooltip.formatter);
    if (typeof tooltip.formatter !== "function")
      throw new Error("Missing formatter");
    const point = (seriesId: string, type: string, original: Date) => ({
      seriesId,
      seriesName: seriesId,
      componentSubType: type,
      value: [start.getTime() + 1800_000, 2, original.getTime()],
      color: "red",
    });
    const container = document.createElement("div");
    render(
      tooltip.formatter([
        point("temperature-sensor.outdoor", "line", start),
        point("energy", "bar", start),
        point("compare-temperature-sensor.outdoor", "line", previous),
        point("compare-energy", "bar", previous),
      ]),
      container
    );
    assert.lengthOf(container.textContent!.match(/00:00 – 01:00/g) ?? [], 2);

    render(
      tooltip.formatter([point("temperature-sensor.outdoor", "line", start)]),
      container
    );
    assert.include(container.textContent, "00:00");
    assert.notInclude(container.textContent, "01:00");
  });

  it("formats temperature ticks with independent localized precision", () => {
    const hass = createMockHass();
    const locale = {
      ...hass.locale,
      number_format: NumberFormat.decimal_comma,
    };
    const start = new Date("2025-01-02T00:00:00Z");
    const options = getCommonOptions(
      start,
      new Date("2025-01-02T23:59:59Z"),
      locale,
      hass.config,
      "kWh",
      undefined,
      undefined,
      undefined,
      false,
      1,
      undefined,
      "°C"
    );
    assert.isArray(options.yAxis);
    if (!Array.isArray(options.yAxis)) throw new Error("Missing axes");
    const energy = options.yAxis[0];
    const temperature = options.yAxis[1];
    if (
      energy.type !== "value" ||
      temperature.type !== "value" ||
      typeof energy.min !== "function" ||
      typeof temperature.min !== "function" ||
      typeof energy.axisLabel?.formatter !== "function" ||
      typeof temperature.axisLabel?.formatter !== "function"
    ) {
      throw new Error("Missing axis formatting");
    }
    energy.min({ min: 0, max: 100 });
    temperature.min({ min: 10, max: 11 });
    assert.equal(temperature.axisLabel.formatter(10.5, 0, undefined), "10,5");
    assert.equal(energy.axisLabel.formatter(10, 0, undefined), "10");
    temperature.min({ min: 10, max: 10.1 });
    assert.equal(temperature.axisLabel.formatter(10.05, 0, undefined), "10,05");
    assert.equal(energy.axisLabel.formatter(10, 0, undefined), "10");
  });
});
