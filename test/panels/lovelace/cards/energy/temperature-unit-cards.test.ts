import { render } from "lit";
import { assert, describe, it } from "vitest";
import "../../../../../src/panels/lovelace/cards/energy/hui-energy-usage-graph-card";
import "../../../../../src/panels/lovelace/cards/energy/hui-energy-gas-graph-card";
import "../../../../../src/panels/lovelace/cards/energy/hui-energy-devices-detail-graph-card";
import { generateEnergyData } from "../../../../fixtures/energy";
import { createMockHass } from "../../../../fixtures/hass";

describe("energy graph temperature units", () => {
  it.each([
    "hui-energy-usage-graph-card",
    "hui-energy-gas-graph-card",
    "hui-energy-devices-detail-graph-card",
  ] as const)(
    "%s keeps the fetched unit when the configuration changes",
    (tag) => {
      const hass = createMockHass();
      const element = document.createElement(tag);
      const container = document.createElement("div");
      const data = {
        ...generateEnergyData(1, { days: 1 }),
        temperatureUnit: "°C",
      };
      Reflect.set(element, "_config", { type: tag });
      Reflect.set(element, "_i18n", hass);
      Reflect.set(element, "_hassConfig", {
        config: {
          ...hass.config,
          unit_system: { ...hass.config.unit_system, temperature: "°C" },
        },
      });
      Reflect.set(element, "_data", data);
      Reflect.set(element, "_hasTemperature", true);
      Reflect.set(element, "_temperatureLegend", [
        { id: "temperature-sensor.outdoor", name: "Outdoor" },
      ]);

      const unit = () => {
        render(Reflect.get(element, "render").call(element), container);
        const options = container.querySelector("ha-chart-base")?.options;
        const axes = options?.yAxis;
        if (!Array.isArray(axes)) throw new Error("Missing temperature axis");
        const axisUnit = axes[1].name;
        if (!axisUnit) throw new Error("Missing temperature unit");
        const tooltip = options?.tooltip;
        if (
          !tooltip ||
          Array.isArray(tooltip) ||
          typeof tooltip.formatter !== "function"
        ) {
          throw new Error("Missing tooltip formatter");
        }
        const tooltipContainer = document.createElement("div");
        render(
          tooltip.formatter([
            {
              seriesId: "temperature-sensor.outdoor",
              seriesName: "Outdoor",
              componentSubType: "line",
              value: [data.start.getTime(), 10, data.start.getTime()],
              color: "red",
            },
          ]),
          tooltipContainer
        );
        assert.include(tooltipContainer.textContent, axisUnit);
        return axisUnit;
      };
      assert.equal(unit(), "°C");

      Reflect.set(element, "_hassConfig", {
        config: {
          ...hass.config,
          unit_system: { ...hass.config.unit_system, temperature: "°F" },
        },
      });
      assert.equal(unit(), "°C");
      Reflect.set(element, "_data", { ...data, temperatureUnit: "°F" });
      assert.equal(unit(), "°F");
    }
  );
});
