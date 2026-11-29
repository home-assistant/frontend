import { assert, it, vi } from "vitest";
import type { EnergyPreferences } from "../../../../src/data/energy";
import { EMPTY_PREFERENCES } from "../../../../src/data/energy";
import type { HomeAssistant } from "../../../../src/types";
import { createMockHass } from "../../../fixtures/hass";
import "../../../../src/panels/config/energy/ha-config-energy";

it("serializes temperature saves and applies each edit to the latest preferences", async () => {
  const hass = createMockHass();
  const pending: {
    prefs: Partial<EnergyPreferences>;
    resolve: (prefs: EnergyPreferences) => void;
  }[] = [];
  const callWS = vi.fn((message: Record<string, unknown>) => {
    assert.equal(message.type, "energy/save_prefs");
    const { type: _type, ...prefs } = message as Partial<EnergyPreferences> & {
      type: string;
    };
    return new Promise<EnergyPreferences>((resolve) => {
      pending.push({ prefs, resolve });
    });
  });
  const element = document.createElement("ha-config-energy");
  Reflect.set(element, "hass", {
    ...hass,
    connection: {},
    panelUrl: "",
    callWS: callWS as HomeAssistant["callWS"],
  });
  const initial: EnergyPreferences = {
    ...EMPTY_PREFERENCES,
    temperature_sensors_electricity: [{ entity_id: "sensor.outdoor" }],
  };
  Reflect.set(element, "_preferences", initial);
  const save = Reflect.get(element, "_saveTemperatureSensors").bind(element);

  const addSensor = save("electricity", (sensors) => [
    ...sensors,
    { entity_id: "sensor.room", name: "Room" },
  ]);
  const renameOutdoorSensor = save("electricity", (sensors) =>
    sensors.map((sensor) =>
      sensor.entity_id === "sensor.outdoor"
        ? { ...sensor, name: "Outside" }
        : sensor
    )
  );

  await vi.waitFor(() => assert.lengthOf(pending, 1));
  assert.deepEqual(pending[0].prefs, {
    temperature_sensors_electricity: [
      { entity_id: "sensor.outdoor" },
      { entity_id: "sensor.room", name: "Room" },
    ],
  });
  assert.lengthOf(pending, 1);
  pending[0].resolve({
    ...initial,
    temperature_sensors_electricity: [
      { entity_id: "sensor.outdoor" },
      { entity_id: "sensor.room", name: "Room" },
    ],
  });

  await vi.waitFor(() => assert.lengthOf(pending, 2));
  assert.deepEqual(pending[1].prefs, {
    temperature_sensors_electricity: [
      { entity_id: "sensor.outdoor", name: "Outside" },
      { entity_id: "sensor.room", name: "Room" },
    ],
  });
  pending[1].resolve({
    ...initial,
    temperature_sensors_electricity: [
      { entity_id: "sensor.outdoor", name: "Outside" },
      { entity_id: "sensor.room", name: "Room" },
    ],
  });

  await Promise.all([addSensor, renameOutdoorSensor]);
  assert.deepEqual(
    Reflect.get(element, "_preferences").temperature_sensors_electricity,
    [
      { entity_id: "sensor.outdoor", name: "Outside" },
      { entity_id: "sensor.room", name: "Room" },
    ]
  );
});
