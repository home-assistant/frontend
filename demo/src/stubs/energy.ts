import { format, startOfToday, startOfTomorrow } from "date-fns";
import type {
  EnergyInfo,
  EnergyPreferences,
  EnergySolarForecasts,
  FossilEnergyConsumption,
} from "../../../src/data/energy";
import type { MockHomeAssistant } from "../../../src/fake_data/provide_hass";

export const mockEnergy = (hass: MockHomeAssistant) => {
  const prefs: EnergyPreferences = {
    sources: [
      {
        resource: "electricity",
        type: "meter",
        stat_energy_from: "sensor.energy_consumption_tarif_1",
        stat_energy_to: "sensor.energy_production_tarif_1",
        stat_cost: "sensor.energy_consumption_tarif_1_cost",
        stat_compensation: "sensor.energy_production_tarif_1_compensation",
        entity_energy_price: null,
        number_energy_price: null,
        entity_energy_price_export: null,
        number_energy_price_export: null,
        stat_rate: "sensor.power_grid",
      },
      {
        resource: "electricity",
        type: "meter",
        stat_energy_from: "sensor.energy_consumption_tarif_2",
        stat_energy_to: "sensor.energy_production_tarif_2",
        stat_cost: "sensor.energy_consumption_tarif_2_cost",
        stat_compensation: "sensor.energy_production_tarif_2_compensation",
        entity_energy_price: null,
        number_energy_price: null,
        entity_energy_price_export: null,
        number_energy_price_export: null,
        stat_rate: "sensor.power_grid_return",
      },
      {
        resource: "electricity",
        type: "production",
        stat_energy_from: "sensor.solar_production",
        stat_rate: "sensor.power_solar",
        config_entry_solar_forecast: ["solar_forecast"],
      },
      {
        resource: "electricity",
        type: "storage",
        stat_energy_from: "sensor.battery_output",
        stat_energy_to: "sensor.battery_input",
        stat_rate: "sensor.power_battery",
      },
      {
        resource: "electricity",
        type: "storage",
        name: "Powerwall",
        stat_energy_from_grid: "sensor.powerwall_from_grid",
        stat_energy_from_solar: "sensor.powerwall_from_solar",
        stat_energy_to_home: "sensor.powerwall_to_home",
        stat_energy_to_grid: "sensor.powerwall_to_grid",
        stat_rate: "sensor.powerwall_power",
        rate_config: {
          stat_rate_from_grid: "sensor.powerwall_power_from_grid",
          stat_rate_from_solar: "sensor.powerwall_power_from_solar",
          stat_rate_to_home: "sensor.powerwall_power_to_home",
          stat_rate_to_grid: "sensor.powerwall_power_to_grid",
        },
        stat_soc: "sensor.powerwall_battery_level",
        capacity: 13.5,
      },
      {
        resource: "gas",
        type: "meter",
        stat_energy_from: "sensor.energy_gas",
        stat_cost: "sensor.energy_gas_cost",
        entity_energy_price: null,
        number_energy_price: null,
      },
      {
        resource: "water",
        type: "meter",
        stat_energy_from: "sensor.energy_water",
        stat_cost: "sensor.energy_water_cost",
        entity_energy_price: null,
        number_energy_price: null,
      },
    ],
    devices: [
      {
        resource: "electricity",
        stat_consumption: "sensor.energy_car",
        stat_rate: "sensor.power_car",
      },
      {
        resource: "electricity",
        stat_consumption: "sensor.energy_ac",
        stat_rate: "sensor.power_ac",
      },
      {
        resource: "electricity",
        stat_consumption: "sensor.energy_washing_machine",
        stat_rate: "sensor.power_washing_machine",
      },
      {
        resource: "electricity",
        stat_consumption: "sensor.energy_dryer",
        stat_rate: "sensor.power_dryer",
      },
      {
        resource: "electricity",
        stat_consumption: "sensor.energy_heat_pump",
        stat_rate: "sensor.power_heat_pump",
      },
      {
        resource: "electricity",
        stat_consumption: "sensor.energy_boiler",
        stat_rate: "sensor.power_boiler",
      },
      {
        resource: "water",
        stat_consumption: "sensor.water_kitchen",
      },
      {
        resource: "water",
        stat_consumption: "sensor.water_garden",
      },
      {
        resource: "gas",
        stat_consumption: "sensor.gas_kitchen",
      },
      {
        resource: "gas",
        stat_consumption: "sensor.gas_heat_pump",
      },
    ],
    fixed_costs: [],
  };
  hass.mockWS("energy/get_prefs", (): EnergyPreferences => prefs);
  hass.mockWS("energy/info", (): EnergyInfo => ({
    cost_sensors: {},
    fixed_cost_sensors: {},
    solar_forecast_domains: [],
  }));
  hass.mockWS("energy/validate", () => ({
    sources: prefs.sources.map(() => []),
    devices: prefs.devices.map(() => []),
    fixed_costs: prefs.fixed_costs.map(() => []),
  }));
  hass.mockWS(
    "energy/fossil_energy_consumption",
    ({ period }): FossilEnergyConsumption => ({
      start: period === "month" ? 250 : period === "day" ? 10 : 2,
    })
  );
  const todayString = format(startOfToday(), "yyyy-MM-dd");
  const tomorrowString = format(startOfTomorrow(), "yyyy-MM-dd");
  hass.mockWS("energy/solar_forecast", (): EnergySolarForecasts => ({
    solar_forecast: {
      wh_hours: {
        [`${todayString}T06:00:00`]: 0,
        [`${todayString}T06:23:00`]: 6,
        [`${todayString}T06:45:00`]: 39,
        [`${todayString}T07:00:00`]: 28,
        [`${todayString}T08:00:00`]: 208,
        [`${todayString}T09:00:00`]: 352,
        [`${todayString}T10:00:00`]: 544,
        [`${todayString}T11:00:00`]: 748,
        [`${todayString}T12:00:00`]: 1259,
        [`${todayString}T13:00:00`]: 1361,
        [`${todayString}T14:00:00`]: 1373,
        [`${todayString}T15:00:00`]: 1370,
        [`${todayString}T16:00:00`]: 1186,
        [`${todayString}T17:00:00`]: 937,
        [`${todayString}T18:00:00`]: 652,
        [`${todayString}T19:00:00`]: 370,
        [`${todayString}T20:00:00`]: 155,
        [`${todayString}T21:48:00`]: 24,
        [`${todayString}T22:36:00`]: 0,
        [`${tomorrowString}T06:01:00`]: 0,
        [`${tomorrowString}T06:23:00`]: 9,
        [`${tomorrowString}T06:45:00`]: 47,
        [`${tomorrowString}T07:00:00`]: 48,
        [`${tomorrowString}T08:00:00`]: 473,
        [`${tomorrowString}T09:00:00`]: 827,
        [`${tomorrowString}T10:00:00`]: 1153,
        [`${tomorrowString}T11:00:00`]: 1413,
        [`${tomorrowString}T12:00:00`]: 1590,
        [`${tomorrowString}T13:00:00`]: 1652,
        [`${tomorrowString}T14:00:00`]: 1612,
        [`${tomorrowString}T15:00:00`]: 1438,
        [`${tomorrowString}T16:00:00`]: 1149,
        [`${tomorrowString}T17:00:00`]: 830,
        [`${tomorrowString}T18:00:00`]: 542,
        [`${tomorrowString}T19:00:00`]: 311,
        [`${tomorrowString}T20:00:00`]: 140,
        [`${tomorrowString}T21:47:00`]: 22,
        [`${tomorrowString}T22:34:00`]: 0,
      },
    },
  }));
};
