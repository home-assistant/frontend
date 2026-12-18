import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it, vi } from "vitest";

import {
  confirmIntegrals,
  findIntegral,
  integralTotalUnit,
  integralUnits,
  pendingIntegrals,
  pendingPowerIntegrals,
  splitFlowInput,
} from "../../../../src/panels/config/energy/dialogs/energy-integral";
import type { HomeAssistant, HomeAssistantApi } from "../../../../src/types";

// Confirm the dialog and run its action
vi.mock("../../../../src/dialogs/generic/show-dialog-box", () => ({
  showConfirmationDialog: vi.fn(
    async (_element: HTMLElement, params: { action?: () => Promise<void> }) => {
      await params.action?.();
      return true;
    }
  ),
}));

const ENERGY_UNITS = ["GJ", "kWh", "MJ", "mWh", "MWh", "Wh"];
const WATER_UNITS = ["CCF", "ft³", "m³", "gal", "L", "MCF"];
const GAS_UNITS = ["CCF", "ft³", "m³", "L", "MCF"];

describe("integralUnits", () => {
  it("scales watt-hours up to kWh", () => {
    expect(integralUnits("W", ENERGY_UNITS)).toEqual({
      unit_time: "h",
      unit_prefix: "k",
    });
  });

  it("keeps units that already are energy units after integrating", () => {
    expect(integralUnits("kW", ENERGY_UNITS)).toEqual({ unit_time: "h" });
    expect(integralUnits("MW", ENERGY_UNITS)).toEqual({ unit_time: "h" });
    expect(integralUnits("mW", ENERGY_UNITS)).toEqual({ unit_time: "h" });
  });

  it("rejects units that do not integrate to an energy unit", () => {
    expect(integralUnits("BTU/h", ENERGY_UNITS)).toBeUndefined();
    expect(integralUnits("A", ENERGY_UNITS)).toBeUndefined();
    expect(integralUnits(undefined, ENERGY_UNITS)).toBeUndefined();
  });

  it("cancels the time divisor of flow rates", () => {
    expect(integralUnits("L/min", WATER_UNITS)).toEqual({ unit_time: "min" });
    expect(integralUnits("m³/h", GAS_UNITS)).toEqual({ unit_time: "h" });
    expect(integralUnits("gal/d", WATER_UNITS)).toEqual({ unit_time: "d" });
  });

  it("rejects flow rates that do not integrate to a volume unit", () => {
    expect(integralUnits("mL/s", WATER_UNITS)).toBeUndefined();
    expect(integralUnits("gal/min", GAS_UNITS)).toBeUndefined();
  });
});

describe("integralTotalUnit", () => {
  it("returns the unit the helper reports", () => {
    expect(integralTotalUnit("W", { unit_time: "h", unit_prefix: "k" })).toBe(
      "kWh"
    );
    expect(integralTotalUnit("ft³/min", { unit_time: "min" })).toBe("ft³");
  });
});

describe("findIntegral", () => {
  const state = (
    entityId: string,
    attributes: HassEntityState["attributes"]
  ): HassEntityState => ({
    entity_id: entityId,
    state: "1",
    attributes,
    last_changed: "",
    last_updated: "",
    context: { id: "", parent_id: null, user_id: null },
  });

  const states: HomeAssistant["states"] = {
    "sensor.fridge_power": state("sensor.fridge_power", {
      device_class: "power",
    }),
    "sensor.fridge_template_energy": state("sensor.fridge_template_energy", {
      device_class: "energy",
      source: "sensor.fridge_power",
    }),
    "sensor.fridge_energy": state("sensor.fridge_energy", {
      device_class: "energy",
      source: "sensor.fridge_power",
    }),
  };

  const entities = {
    "sensor.fridge_template_energy": {
      entity_id: "sensor.fridge_template_energy",
      platform: "template",
      labels: [],
    },
    "sensor.fridge_energy": {
      entity_id: "sensor.fridge_energy",
      platform: "integration",
      labels: [],
    },
  } as HomeAssistant["entities"];

  it("finds the Integral helper of the power sensor", () => {
    expect(
      findIntegral(states, entities, "sensor.fridge_power", "energy")
    ).toBe("sensor.fridge_energy");
  });

  it("skips excluded helpers and other power sensors", () => {
    expect(
      findIntegral(states, entities, "sensor.fridge_power", "energy", [
        "sensor.fridge_energy",
      ])
    ).toBeUndefined();
    expect(
      findIntegral(states, entities, "sensor.oven_power", "energy")
    ).toBeUndefined();
  });
});

describe("pendingPowerIntegrals", () => {
  const states = {
    "sensor.import_power": { attributes: { unit_of_measurement: "W" } },
    "sensor.export_power": { attributes: { unit_of_measurement: "kW" } },
  } as unknown as HomeAssistant["states"];

  it("offers the missing energy of two power sensors", () => {
    expect(
      pendingPowerIntegrals(
        states,
        { stat_energy_from: "sensor.import_energy", stat_energy_to: null },
        "two_sensors",
        {
          stat_rate_from: "sensor.import_power",
          stat_rate_to: "sensor.export_power",
        },
        ENERGY_UNITS,
        true
      )
    ).toEqual([
      {
        energy: "stat_energy_to",
        rate: "sensor.export_power",
        units: { unit_time: "h" },
      },
    ]);
  });

  it("splits a standard sensor, positive is import", () => {
    expect(
      pendingPowerIntegrals(
        states,
        {},
        "standard",
        { stat_rate: "sensor.import_power" },
        ENERGY_UNITS,
        true
      )
    ).toEqual([
      {
        energy: "stat_energy_from",
        rate: "sensor.import_power",
        units: { unit_time: "h", unit_prefix: "k" },
        sign: "positive",
      },
      {
        energy: "stat_energy_to",
        rate: "sensor.import_power",
        units: { unit_time: "h", unit_prefix: "k" },
        sign: "negative",
      },
    ]);
  });

  it("splits an inverted sensor, positive is export", () => {
    expect(
      pendingPowerIntegrals(
        states,
        { stat_energy_from: null, stat_energy_to: null },
        "inverted",
        { stat_rate_inverted: "sensor.export_power" },
        ENERGY_UNITS,
        true
      ).map(({ energy, sign }) => [energy, sign])
    ).toEqual([
      ["stat_energy_from", "negative"],
      ["stat_energy_to", "positive"],
    ]);
  });

  it("offers nothing while the power settings are unchanged", () => {
    expect(
      pendingPowerIntegrals(
        states,
        {},
        "standard",
        { stat_rate: "sensor.import_power" },
        ENERGY_UNITS,
        false
      )
    ).toEqual([]);
    expect(
      pendingPowerIntegrals(
        states,
        { stat_energy_from: "sensor.import_energy", stat_energy_to: null },
        "two_sensors",
        {
          stat_rate_from: "sensor.import_power",
          stat_rate_to: "sensor.export_power",
        },
        ENERGY_UNITS,
        false
      )
    ).toEqual([]);
  });

  it("skips a signed sensor once an energy statistic is set", () => {
    expect(
      pendingPowerIntegrals(
        states,
        { stat_energy_from: "sensor.import_energy", stat_energy_to: null },
        "standard",
        { stat_rate: "sensor.import_power" },
        ENERGY_UNITS,
        true
      )
    ).toEqual([]);
  });
});

describe("splitFlowInput", () => {
  it("keeps the negative values as positive power", () => {
    expect(
      splitFlowInput(
        "Grid export power",
        "sensor.grid_power",
        "negative",
        "W",
        "device_1"
      )
    ).toEqual({
      name: "Grid export power",
      state: "{{ [0, -(states('sensor.grid_power') | float)] | max }}",
      device_class: "power",
      state_class: "measurement",
      unit_of_measurement: "W",
      device_id: "device_1",
      additional_options: {
        availability: "{{ has_value('sensor.grid_power') }}",
      },
    });
  });

  it("leaves out a missing device", () => {
    expect(
      splitFlowInput("Grid import power", "sensor.grid_power", "positive", "kW")
    ).not.toHaveProperty("device_id");
  });
});

describe("pendingIntegrals", () => {
  const states = {
    "sensor.grid_charge_power": { attributes: { unit_of_measurement: "W" } },
    "sensor.home_discharge_power": {
      attributes: { unit_of_measurement: "kW" },
    },
    "sensor.solar_charge_current": { attributes: { unit_of_measurement: "A" } },
  } as unknown as HomeAssistant["states"];

  it("offers one helper per power sensor without energy", () => {
    expect(
      pendingIntegrals(
        states,
        { stat_energy_to_grid: "sensor.grid_discharge_energy" },
        [
          ["stat_energy_from_grid", "sensor.grid_charge_power"],
          ["stat_energy_from_solar", "sensor.solar_charge_current"],
          ["stat_energy_to_home", "sensor.home_discharge_power"],
          ["stat_energy_to_grid", "sensor.grid_discharge_power"],
        ],
        ENERGY_UNITS
      )
    ).toEqual([
      {
        energy: "stat_energy_from_grid",
        rate: "sensor.grid_charge_power",
        units: { unit_time: "h", unit_prefix: "k" },
      },
      {
        energy: "stat_energy_to_home",
        rate: "sensor.home_discharge_power",
        units: { unit_time: "h" },
      },
    ]);
  });
});

describe("confirmIntegrals", () => {
  interface Created {
    handler: string;
    input: Record<string, any>;
    entityId: string;
  }

  // Fakes the config flow REST API. Each created entry gets one sensor named
  // after the entry. Integral helpers on a source in failOnce fail one time.
  const fakeApi = (failOnce: string[] = []) => {
    const created: Created[] = [];
    const handlers = new Map<string, string>();
    const sensors = new Map<string, string>();
    const callApi = async (
      method: string,
      path: string,
      data?: Record<string, any>
    ) => {
      if (method === "DELETE") {
        return undefined;
      }
      if (path === "config/config_entries/flow") {
        const flowId = `flow_${handlers.size}`;
        handlers.set(flowId, data!.handler);
        return { type: "form", flow_id: flowId };
      }
      const flowId = path.split("/").pop()!;
      if (data!.next_step_id) {
        return { type: "form", flow_id: flowId };
      }
      const handler = handlers.get(flowId)!;
      const failure = failOnce.indexOf(data!.source);
      if (handler === "integration" && failure !== -1) {
        failOnce.splice(failure, 1);
        throw new Error("Rejected");
      }
      const entryId = `entry_${created.length}`;
      const entityId = `sensor.${data!.name.toLowerCase().replace(/ /g, "_")}`;
      sensors.set(entryId, entityId);
      created.push({ handler, input: data!, entityId });
      return {
        type: "create_entry",
        flow_id: flowId,
        result: { entry_id: entryId },
      };
    };
    const callWS = async ({ item_id }: { item_id: string }) => ({
      entity: [sensors.get(item_id)],
    });
    return {
      api: { callApi, callWS } as unknown as HomeAssistantApi,
      created,
    };
  };

  const state = (
    entityId: string,
    attributes: HassEntityState["attributes"]
  ): HassEntityState => ({
    entity_id: entityId,
    state: "0",
    attributes,
    last_changed: "",
    last_updated: "",
    context: { id: "", parent_id: null, user_id: null },
  });

  const requests = (source: string) => [
    {
      rate: source,
      units: { unit_time: "h", unit_prefix: "k" as const },
      name: "Grid imported energy",
      split: { sign: "positive" as const, name: "Grid import power" },
    },
    {
      rate: source,
      units: { unit_time: "h", unit_prefix: "k" as const },
      name: "Grid exported energy",
      split: { sign: "negative" as const, name: "Grid export power" },
    },
  ];

  const confirm = (
    api: HomeAssistantApi,
    source: string,
    states: HomeAssistant["states"],
    entities: HomeAssistant["entities"]
  ) =>
    confirmIntegrals(document.createElement("div"), {
      api,
      localize: (key: string) => key,
      formatEntityName: () => "",
      deviceClass: "energy",
      states,
      entities,
      requests: requests(source),
      intro: "",
    } as Parameters<typeof confirmIntegrals>[1]);

  // Returns the states and entities core reports for the created helpers
  const live = (source: string, created: Created[]) => {
    const states: HomeAssistant["states"] = {
      [source]: state(source, { unit_of_measurement: "W" }),
    };
    const entities = {} as HomeAssistant["entities"];
    for (const { handler, input, entityId } of created) {
      states[entityId] = state(
        entityId,
        handler === "integration"
          ? { device_class: "energy", source: input.source }
          : { device_class: "power" }
      );
      entities[entityId] = {
        entity_id: entityId,
        platform: handler,
        labels: [],
      } as unknown as HomeAssistant["entities"][string];
    }
    return { states, entities };
  };

  it("creates each split before the Integral helper on it", async () => {
    const { api, created } = fakeApi();
    const { states, entities } = live("sensor.grid_power", []);

    expect(await confirm(api, "sensor.grid_power", states, entities)).toEqual([
      "sensor.grid_imported_energy",
      "sensor.grid_exported_energy",
    ]);
    expect(created.map(({ entityId }) => entityId).sort()).toEqual([
      "sensor.grid_export_power",
      "sensor.grid_exported_energy",
      "sensor.grid_import_power",
      "sensor.grid_imported_energy",
    ]);
    const index = (entityId: string) =>
      created.findIndex((helper) => helper.entityId === entityId);
    expect(index("sensor.grid_import_power")).toBeLessThan(
      index("sensor.grid_imported_energy")
    );
    expect(index("sensor.grid_export_power")).toBeLessThan(
      index("sensor.grid_exported_energy")
    );
    expect(created[index("sensor.grid_imported_energy")].input.source).toBe(
      "sensor.grid_import_power"
    );
    expect(created[index("sensor.grid_exported_energy")].input.source).toBe(
      "sensor.grid_export_power"
    );
  });

  it("reuses the created helpers when retried after a failure", async () => {
    const source = "sensor.retry_power";
    const { api, created } = fakeApi(["sensor.grid_export_power"]);
    const first = live(source, []);

    await expect(
      confirm(api, source, first.states, first.entities)
    ).rejects.toThrow("ui.panel.config.energy.integral.create_failed");
    expect(created.map(({ entityId }) => entityId).sort()).toEqual([
      "sensor.grid_export_power",
      "sensor.grid_import_power",
      "sensor.grid_imported_energy",
    ]);

    const retry = live(source, created);
    expect(await confirm(api, source, retry.states, retry.entities)).toEqual([
      "sensor.grid_imported_energy",
      "sensor.grid_exported_energy",
    ]);
    expect(created.slice(3)).toEqual([
      {
        handler: "integration",
        input: expect.objectContaining({ source: "sensor.grid_export_power" }),
        entityId: "sensor.grid_exported_energy",
      },
    ]);
  });
});
