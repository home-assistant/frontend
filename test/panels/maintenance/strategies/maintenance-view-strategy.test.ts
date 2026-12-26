import { describe, expect, it } from "vitest";
import {
  filterLowBatteryEntities,
  filterProblemEntities,
  MaintenanceViewStrategy,
} from "../../../../src/panels/maintenance/strategies/maintenance-view-strategy";
import {
  mockDevice,
  mockEntity,
} from "../../../common/entity/context/context-mock";
import type { EnergyPreferences } from "../../../../src/data/energy";
import type { LovelaceSectionConfig } from "../../../../src/data/lovelace/config/section";
import type { HomeAssistant } from "../../../../src/types";
import { createMockEntityState, createMockHass } from "../../../fixtures/hass";

describe("filterLowBatteryEntities", () => {
  it("filters numeric battery entities by the low battery threshold", () => {
    const hass = createMockHass({
      "sensor.low_battery": createMockEntityState("sensor.low_battery", "19", {
        device_class: "battery",
      }),
      "sensor.ok_battery": createMockEntityState("sensor.ok_battery", "20", {
        device_class: "battery",
      }),
    });

    expect(
      filterLowBatteryEntities(hass.states, hass.entities, [
        "sensor.low_battery",
        "sensor.ok_battery",
      ])
    ).toEqual(["sensor.low_battery"]);
  });

  it("uses the battery threshold attribute if set", () => {
    const battery = (state: string, battery_threshold?: number) =>
      createMockEntityState("sensor.battery", state, {
        device_class: "battery",
        battery_threshold,
      });
    const hass = createMockHass({
      "sensor.below": battery("30", 31),
      "sensor.default": battery("30"),
      "sensor.off": battery("0", 0),
    });

    expect(
      filterLowBatteryEntities(hass.states, hass.entities, [
        "sensor.below",
        "sensor.default",
        "sensor.off",
      ])
    ).toEqual(["sensor.below"]);
  });

  it("lets a device that reports low itself overrule the percentage", () => {
    const entities = {
      "sensor.battery": mockEntity({
        entity_id: "sensor.battery",
        device_id: "device_1",
      }),
      "binary_sensor.battery_low": mockEntity({
        entity_id: "binary_sensor.battery_low",
        device_id: "device_1",
      }),
    };
    const lowEntities = (reported: string) => {
      const hass = createMockHass(
        {
          "sensor.battery": createMockEntityState("sensor.battery", "5", {
            device_class: "battery",
          }),
          "binary_sensor.battery_low": createMockEntityState(
            "binary_sensor.battery_low",
            reported,
            { device_class: "battery" }
          ),
        },
        { entities }
      );
      return filterLowBatteryEntities(hass.states, hass.entities, [
        "sensor.battery",
        "binary_sensor.battery_low",
      ]);
    };

    expect(lowEntities("off")).toEqual([]);
    expect(lowEntities("on")).toEqual(["binary_sensor.battery_low"]);
    expect(lowEntities("unavailable")).toEqual(["sensor.battery"]);
  });

  it("excludes a low battery when its device is charging", () => {
    const entities = {
      "sensor.device_1_battery": mockEntity({
        entity_id: "sensor.device_1_battery",
        device_id: "device_1",
      }),
      "binary_sensor.device_1_battery_charging": mockEntity({
        entity_id: "binary_sensor.device_1_battery_charging",
        device_id: "device_1",
      }),
      "sensor.device_2_battery": mockEntity({
        entity_id: "sensor.device_2_battery",
        device_id: "device_2",
      }),
      "binary_sensor.device_2_battery_charging": mockEntity({
        entity_id: "binary_sensor.device_2_battery_charging",
        device_id: "device_2",
      }),
    };

    const hass = createMockHass(
      {
        "sensor.device_1_battery": createMockEntityState(
          "sensor.device_1_battery",
          "10",
          { device_class: "battery" }
        ),
        "binary_sensor.device_1_battery_charging": createMockEntityState(
          "binary_sensor.device_1_battery_charging",
          "on",
          { device_class: "battery_charging" }
        ),
        "sensor.device_2_battery": createMockEntityState(
          "sensor.device_2_battery",
          "10",
          { device_class: "battery" }
        ),
        "binary_sensor.device_2_battery_charging": createMockEntityState(
          "binary_sensor.device_2_battery_charging",
          "off",
          { device_class: "battery_charging" }
        ),
      },
      { entities }
    );

    expect(
      filterLowBatteryEntities(hass.states, hass.entities, [
        "sensor.device_1_battery",
        "sensor.device_2_battery",
      ])
    ).toEqual(["sensor.device_2_battery"]);
  });

  it("keeps binary battery sensor behavior unchanged", () => {
    const hass = createMockHass({
      "binary_sensor.low_battery": createMockEntityState(
        "binary_sensor.low_battery",
        "on",
        { device_class: "battery" }
      ),
      "binary_sensor.ok_battery": createMockEntityState(
        "binary_sensor.ok_battery",
        "off",
        { device_class: "battery" }
      ),
    });

    expect(
      filterLowBatteryEntities(hass.states, hass.entities, [
        "binary_sensor.low_battery",
        "binary_sensor.ok_battery",
      ])
    ).toEqual(["binary_sensor.low_battery"]);
  });

  it("binary sensor problems filtered", () => {
    const hass = createMockHass({
      "binary_sensor.has_problem": createMockEntityState(
        "binary_sensor.has_problem",
        "on",
        { device_class: "problem" }
      ),
      "binary_sensor.no_problem": createMockEntityState(
        "binary_sensor.no_problem",
        "off",
        { device_class: "problem" }
      ),
    });

    expect(
      filterLowBatteryEntities(hass.states, hass.entities, [
        "binary_sensor.has_problem",
        "binary_sensor.no_problem",
      ])
    ).toEqual([]);
  });

  it("updates the device lookup when the entity registry changes", () => {
    const states = {
      "sensor.battery": createMockEntityState("sensor.battery", "10", {
        device_class: "battery",
      }),
      "binary_sensor.battery_charging": createMockEntityState(
        "binary_sensor.battery_charging",
        "on",
        { device_class: "battery_charging" }
      ),
    };

    const firstHass = createMockHass(states, {
      entities: {
        "sensor.battery": mockEntity({
          entity_id: "sensor.battery",
          device_id: "device_1",
        }),
        "binary_sensor.battery_charging": mockEntity({
          entity_id: "binary_sensor.battery_charging",
          device_id: "device_1",
        }),
      },
    });

    expect(
      filterLowBatteryEntities(firstHass.states, firstHass.entities, [
        "sensor.battery",
      ])
    ).toEqual([]);

    const secondHass = createMockHass(states, {
      entities: {
        "sensor.battery": mockEntity({
          entity_id: "sensor.battery",
          device_id: "device_1",
        }),
        "binary_sensor.battery_charging": mockEntity({
          entity_id: "binary_sensor.battery_charging",
          device_id: "device_2",
        }),
      },
    });

    expect(
      filterLowBatteryEntities(secondHass.states, secondHass.entities, [
        "sensor.battery",
      ])
    ).toEqual(["sensor.battery"]);
  });
});

describe("filterProblemEntities", () => {
  it("filters only problems", () => {
    const hass = createMockHass({
      "binary_sensor.has_problem": createMockEntityState(
        "binary_sensor.has_problem",
        "on",
        { device_class: "problem" }
      ),
      "binary_sensor.no_problem": createMockEntityState(
        "binary_sensor.no_problem",
        "off",
        { device_class: "problem" }
      ),
      "binary_sensor.other_on": createMockEntityState(
        "binary_sensor.other_on",
        "on",
        { device_class: "other" }
      ),
      "binary_sensor.other_off": createMockEntityState(
        "binary_sensor.other_off",
        "off",
        { device_class: "other" }
      ),
    });
    expect(
      filterProblemEntities(hass.states, [
        "binary_sensor.has_problem",
        "binary_sensor.no_problem",
        "binary_sensor.other_on",
        "binary_sensor.other_off",
      ])
    ).toEqual(["binary_sensor.has_problem"]);
  });
});

const mockEnergyPreferences = (
  hass: HomeAssistant,
  prefs: EnergyPreferences | undefined
) => {
  // energy/get_prefs raises when energy is not configured
  hass.callWS = (async () => {
    if (!prefs) {
      throw new Error("No prefs");
    }
    return prefs;
  }) as HomeAssistant["callWS"];
};

describe("MaintenanceViewStrategy.generate", () => {
  it("names problem tiles after the device and the entity", async () => {
    const hass = createMockHass(
      {
        "sensor.microwave_battery": createMockEntityState(
          "sensor.microwave_battery",
          "80",
          { device_class: "battery" }
        ),
        "binary_sensor.microwave_overheating": createMockEntityState(
          "binary_sensor.microwave_overheating",
          "off",
          { device_class: "problem" }
        ),
        "binary_sensor.standalone_problem": createMockEntityState(
          "binary_sensor.standalone_problem",
          "off",
          { device_class: "problem" }
        ),
      },
      {
        devices: {
          microwave: mockDevice({ id: "microwave", name: "Microwave" }),
        },
        entities: {
          "sensor.microwave_battery": mockEntity({
            entity_id: "sensor.microwave_battery",
            device_id: "microwave",
          }),
          "binary_sensor.microwave_overheating": mockEntity({
            entity_id: "binary_sensor.microwave_overheating",
            device_id: "microwave",
          }),
          "binary_sensor.standalone_problem": mockEntity({
            entity_id: "binary_sensor.standalone_problem",
          }),
        },
      }
    );

    mockEnergyPreferences(hass, undefined);

    const view = await MaintenanceViewStrategy.generate(
      { type: "maintenance" },
      hass
    );

    const section = view.sections?.[0] as LovelaceSectionConfig;

    expect(section.cards?.slice(1)).toEqual([
      {
        type: "tile",
        entity: "sensor.microwave_battery",
        name: { type: "device" },
      },
      {
        type: "tile",
        entity: "binary_sensor.microwave_overheating",
        name: [{ type: "device" }, { type: "entity" }],
      },
      {
        type: "tile",
        entity: "binary_sensor.standalone_problem",
        name: { type: "entity" },
      },
    ]);
  });

  it("leaves out the state of charge sensor of a home battery", async () => {
    // Create two battery sensors, both low
    const hass = createMockHass({
      "sensor.home_battery_soc": createMockEntityState(
        "sensor.home_battery_soc",
        "9",
        { device_class: "battery" }
      ),
      "sensor.remote_battery": createMockEntityState(
        "sensor.remote_battery",
        "9",
        { device_class: "battery" }
      ),
    });

    // Set one of them as the home battery's state of charge in the energy settings
    mockEnergyPreferences(hass, {
      sources: [
        {
          resource: "electricity",
          type: "storage",
          stat_energy_from: "sensor.home_battery_out",
          stat_energy_to: "sensor.home_battery_in",
          stat_soc: "sensor.home_battery_soc",
        },
      ],
      devices: [],
    } as unknown as EnergyPreferences);

    const view = await MaintenanceViewStrategy.generate(
      { type: "maintenance" },
      hass
    );

    // Skip the section heading and expect only the other battery's tile
    const section = view.sections?.[0] as LovelaceSectionConfig;
    expect(section.cards?.slice(1)).toEqual([
      {
        type: "tile",
        entity: "sensor.remote_battery",
        name: { type: "entity" },
      },
    ]);
  });

  it("leaves out the batteries of companion app devices", async () => {
    // Create a low phone battery and a low remote battery
    const hass = createMockHass(
      {
        "sensor.phone_battery_level": createMockEntityState(
          "sensor.phone_battery_level",
          "9",
          { device_class: "battery" }
        ),
        "sensor.remote_battery": createMockEntityState(
          "sensor.remote_battery",
          "9",
          { device_class: "battery" }
        ),
      },
      {
        entities: {
          "sensor.phone_battery_level": mockEntity({
            entity_id: "sensor.phone_battery_level",
            platform: "mobile_app",
          }),
        },
      }
    );
    mockEnergyPreferences(hass, undefined);

    const view = await MaintenanceViewStrategy.generate(
      { type: "maintenance" },
      hass
    );

    // Skip the section heading and expect only the remote's tile
    const section = view.sections?.[0] as LovelaceSectionConfig;
    expect(section.cards?.slice(1)).toEqual([
      {
        type: "tile",
        entity: "sensor.remote_battery",
        name: { type: "entity" },
      },
    ]);
  });

  const createBatteryHass = () => {
    const hass = createMockHass({
      "sensor.car_target_charge": createMockEntityState(
        "sensor.car_target_charge",
        "80",
        { device_class: "battery" }
      ),
      "sensor.remote_battery": createMockEntityState(
        "sensor.remote_battery",
        "80",
        { device_class: "battery" }
      ),
    });
    mockEnergyPreferences(hass, undefined);
    return hass;
  };

  it("leaves hidden entities out of the view", async () => {
    const view = await MaintenanceViewStrategy.generate(
      { type: "maintenance", hidden: ["sensor.car_target_charge"] },
      createBatteryHass()
    );

    const section = view.sections?.[0] as LovelaceSectionConfig;

    expect(section.cards?.slice(1)).toEqual([
      {
        type: "tile",
        entity: "sensor.remote_battery",
        name: { type: "entity" },
      },
    ]);
  });

  it("adds visibility metadata to the tiles only in edit mode", async () => {
    const hass = createBatteryHass();
    const tiles = async (editMode: boolean) =>
      (
        (
          await MaintenanceViewStrategy.generate(
            { type: "maintenance" },
            hass,
            {
              editMode,
            }
          )
        ).sections?.[0] as LovelaceSectionConfig
      ).cards?.slice(1);

    expect((await tiles(false))?.map((card) => card.metadata)).toEqual([
      undefined,
      undefined,
    ]);
    expect((await tiles(true))?.map((card) => card.metadata)).toEqual([
      { id: "sensor.car_target_charge", hideable: true },
      { id: "sensor.remote_battery", hideable: true },
    ]);
  });
});
