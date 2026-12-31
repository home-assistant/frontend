import { describe, it, assert, expect, vi } from "vitest";
import { computeDomain } from "../../src/common/entity/compute_domain";
import {
  HistoryStream,
  computeHistory,
  convertStatisticsToHistory,
  isTimelineEntity,
  mergeHistoryResults,
} from "../../src/data/history";
import { StatisticMeanType } from "../../src/data/recorder";
import type { HomeAssistant } from "../../src/types";

import {
  mockArea,
  mockDevice,
  mockEntity,
} from "../common/entity/context/context-mock";
import { createMockEntityState, createMockHass } from "../fixtures/hass";

describe("HistoryStream.processMessage", () => {
  it("should delete lc from boundary state when pruning expired history", () => {
    const now = Date.now();
    const hoursToShow = 1;
    const stream = new HistoryStream(hoursToShow);
    const purgeBeforePythonTime = (now - 60 * 60 * hoursToShow * 1000) / 1000;

    // Seed combinedHistory with states where lc differs from lu
    // (simulating a sensor reporting the same value multiple times)
    const oldLc = purgeBeforePythonTime - 3600; // lc is 1 hour before purge time
    const oldLu = purgeBeforePythonTime - 10; // lu is 10 seconds before purge time
    stream.combinedHistory = {
      "sensor.power": [
        { s: "500", a: {}, lc: oldLc, lu: oldLu },
        { s: "500", a: {}, lu: purgeBeforePythonTime + 100 },
      ],
    };

    vi.useFakeTimers();
    vi.setSystemTime(now);

    const result = stream.processMessage({
      states: {
        "sensor.power": [{ s: "510", a: {}, lu: purgeBeforePythonTime + 200 }],
      },
    });

    vi.useRealTimers();

    const boundaryState = result["sensor.power"][0];
    // lc should be deleted so chart uses lu instead of stale lc
    assert.equal(boundaryState.lc, undefined);
    // lu should be set to approximately purgeBeforePythonTime
    assert.closeTo(boundaryState.lu, purgeBeforePythonTime, 1);
    // value should be preserved from the expired state
    assert.equal(boundaryState.s, "500");
  });

  it("should handle boundary state without lc correctly", () => {
    const now = Date.now();
    const hoursToShow = 1;
    const stream = new HistoryStream(hoursToShow);
    const purgeBeforePythonTime = (now - 60 * 60 * hoursToShow * 1000) / 1000;

    // State without lc (lc equals lu, so lc is omitted)
    stream.combinedHistory = {
      "sensor.power": [
        { s: "500", a: {}, lu: purgeBeforePythonTime - 10 },
        { s: "510", a: {}, lu: purgeBeforePythonTime + 100 },
      ],
    };

    vi.useFakeTimers();
    vi.setSystemTime(now);

    const result = stream.processMessage({
      states: {
        "sensor.power": [{ s: "520", a: {}, lu: purgeBeforePythonTime + 200 }],
      },
    });

    vi.useRealTimers();

    const boundaryState = result["sensor.power"][0];
    assert.equal(boundaryState.lc, undefined);
    assert.closeTo(boundaryState.lu, purgeBeforePythonTime, 1);
    assert.equal(boundaryState.s, "500");
  });

  it("should not modify states when none are expired", () => {
    const now = Date.now();
    const hoursToShow = 1;
    const stream = new HistoryStream(hoursToShow);
    const purgeBeforePythonTime = (now - 60 * 60 * hoursToShow * 1000) / 1000;

    // All states are within the time window
    stream.combinedHistory = {
      "sensor.power": [
        {
          s: "500",
          a: {},
          lc: purgeBeforePythonTime + 50,
          lu: purgeBeforePythonTime + 100,
        },
      ],
    };

    vi.useFakeTimers();
    vi.setSystemTime(now);

    const result = stream.processMessage({
      states: {
        "sensor.power": [{ s: "510", a: {}, lu: purgeBeforePythonTime + 200 }],
      },
    });

    vi.useRealTimers();

    // First state should retain its original lc since it wasn't expired
    const firstState = result["sensor.power"][0];
    assert.equal(firstState.lc, purgeBeforePythonTime + 50);
    assert.equal(firstState.lu, purgeBeforePythonTime + 100);
  });
});

const historyArgs = (hass: HomeAssistant, rtl = false) =>
  [
    hass.states,
    hass.entities,
    hass.devices,
    hass.config,
    hass.locale,
    hass.localize,
    hass.formatEntityName,
    rtl,
  ] as const;

const namedHistoryArgs = (options: {
  entityId: string;
  entityName?: string;
  deviceName: string;
  attributes?: Record<string, unknown>;
  rtl?: boolean;
}) =>
  historyArgs(
    createMockHass(
      {
        [options.entityId]: createMockEntityState(
          options.entityId,
          "on",
          options.attributes ?? { friendly_name: "Caméra Allée Battery state" }
        ),
      },
      {
        entities: {
          [options.entityId]: mockEntity({
            entity_id: options.entityId,
            name: options.entityName,
            device_id: "device_1",
          }),
        },
        devices: {
          device_1: mockDevice({
            id: "device_1",
            name: options.deviceName,
          }),
        },
      }
    ),
    options.rtl
  );

const binaryHistory = (entityId: string, friendlyName?: string) => ({
  [entityId]: [
    {
      s: "on",
      a: friendlyName ? { friendly_name: friendlyName } : {},
      lu: 1_700_000_000,
    },
  ],
});

const numericHistory = (entityId: string, friendlyName?: string) => ({
  [entityId]: [
    {
      s: "12",
      a: {
        unit_of_measurement: "W",
        ...(friendlyName ? { friendly_name: friendlyName } : {}),
      },
      lu: 1_700_000_000,
    },
  ],
});

describe("computeHistory entity names", () => {
  it("labels a timeline entity as Device ▸ Entity when the entity has its own name", () => {
    const entityId = "binary_sensor.allee_battery";
    const result = computeHistory(
      ...namedHistoryArgs({
        entityId,
        entityName: "Battery state",
        deviceName: "Caméra Allée",
      }),
      binaryHistory(entityId),
      []
    );
    expect(result.timeline[0]?.name).toBe("Caméra Allée ▸ Battery state");
  });

  it("labels a line entity as Device ▸ Entity when the entity has its own name", () => {
    const entityId = "sensor.allee_power";
    const result = computeHistory(
      ...namedHistoryArgs({
        entityId,
        entityName: "Power",
        deviceName: "Caméra Allée",
        attributes: {
          unit_of_measurement: "W",
          friendly_name: "Caméra Allée Power",
        },
      }),
      numericHistory(entityId),
      []
    );
    expect(result.line[0]?.data[0]?.name).toBe("Caméra Allée ▸ Power");
  });

  it("uses just the device name when the entity has no name of its own", () => {
    const entityId = "binary_sensor.desk";
    const result = computeHistory(
      ...namedHistoryArgs({
        entityId,
        deviceName: "Desk",
        attributes: { friendly_name: "Desk" },
      }),
      binaryHistory(entityId),
      []
    );
    expect(result.timeline[0]?.name).toBe("Desk");
  });

  it("falls back to friendly_name when the entity has no current state", () => {
    const entityId = "binary_sensor.removed";
    const result = computeHistory(
      ...historyArgs(createMockHass()),
      binaryHistory(entityId, "Gone sensor"),
      []
    );
    expect(result.timeline[0]?.name).toBe("Gone sensor");
  });

  it("uses the RTL separator when the language is RTL", () => {
    const entityId = "binary_sensor.allee_battery";
    const result = computeHistory(
      ...namedHistoryArgs({
        entityId,
        entityName: "Battery state",
        deviceName: "Caméra Allée",
        rtl: true,
      }),
      binaryHistory(entityId),
      []
    );
    expect(result.timeline[0]?.name).toBe("Caméra Allée ◂ Battery state");
  });
  it("includes the area when entities with the same name span multiple areas", () => {
    const firstEntityId = "sensor.living_room_humidity";
    const secondEntityId = "sensor.bedroom_humidity";

    const hass = createMockHass(
      {
        [firstEntityId]: createMockEntityState(firstEntityId, "50", {
          unit_of_measurement: "%",
        }),
        [secondEntityId]: createMockEntityState(secondEntityId, "60", {
          unit_of_measurement: "%",
        }),
      },
      {
        entities: {
          [firstEntityId]: mockEntity({
            entity_id: firstEntityId,
            name: "Humidity",
            device_id: "device_1",
          }),
          [secondEntityId]: mockEntity({
            entity_id: secondEntityId,
            name: "Humidity",
            device_id: "device_2",
          }),
        },
        devices: {
          device_1: mockDevice({
            id: "device_1",
            name: "Climate sensor",
            area_id: "living_room",
          }),
          device_2: mockDevice({
            id: "device_2",
            name: "Climate sensor",
            area_id: "bedroom",
          }),
        },
        areas: {
          living_room: mockArea({
            area_id: "living_room",
            name: "Living Room",
          }),
          bedroom: mockArea({
            area_id: "bedroom",
            name: "Bedroom",
          }),
        },
      }
    );

    const result = computeHistory(
      ...historyArgs(hass),
      {
        [firstEntityId]: [
          { s: "50", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
        [secondEntityId]: [
          { s: "60", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
      },
      []
    );

    expect(result.line[0]?.data.map(({ name }) => name)).toEqual([
      "Living Room ▸ Climate sensor ▸ Humidity",
      "Bedroom ▸ Climate sensor ▸ Humidity",
    ]);
  });

  it("does not include areas from entities with empty history", () => {
    const firstEntityId = "sensor.living_room_humidity";
    const secondEntityId = "sensor.bedroom_humidity";

    const result = computeHistory(
      ...historyArgs(
        createMockHass(
          {
            [firstEntityId]: createMockEntityState(firstEntityId, "50", {
              unit_of_measurement: "%",
            }),
            [secondEntityId]: createMockEntityState(secondEntityId, "60", {
              unit_of_measurement: "%",
            }),
          },
          {
            entities: {
              [firstEntityId]: mockEntity({
                entity_id: firstEntityId,
                name: "Humidity",
                device_id: "device_1",
              }),
              [secondEntityId]: mockEntity({
                entity_id: secondEntityId,
                name: "Humidity",
                device_id: "device_2",
              }),
            },
            devices: {
              device_1: mockDevice({
                id: "device_1",
                name: "Climate sensor",
                area_id: "living_room",
              }),
              device_2: mockDevice({
                id: "device_2",
                name: "Climate sensor",
                area_id: "bedroom",
              }),
            },
            areas: {
              living_room: mockArea({
                area_id: "living_room",
                name: "Living Room",
              }),
              bedroom: mockArea({
                area_id: "bedroom",
                name: "Bedroom",
              }),
            },
          }
        )
      ),
      {
        [firstEntityId]: [
          { s: "50", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
        [secondEntityId]: [],
      },
      []
    );

    expect(result.line[0]?.data.map(({ name }) => name)).toEqual([
      "Climate sensor ▸ Humidity",
    ]);
  });

  it("includes areas across different unit groups", () => {
    const firstEntityId = "sensor.living_room_humidity";
    const secondEntityId = "sensor.bedroom_humidity";

    const result = computeHistory(
      ...historyArgs(
        createMockHass(
          {
            [firstEntityId]: createMockEntityState(firstEntityId, "50", {
              unit_of_measurement: "%",
            }),
            [secondEntityId]: createMockEntityState(secondEntityId, "22", {
              unit_of_measurement: "°C",
            }),
          },
          {
            entities: {
              [firstEntityId]: mockEntity({
                entity_id: firstEntityId,
                name: "Humidity",
                device_id: "device_1",
              }),
              [secondEntityId]: mockEntity({
                entity_id: secondEntityId,
                name: "Humidity",
                device_id: "device_2",
              }),
            },
            devices: {
              device_1: mockDevice({
                id: "device_1",
                name: "Climate sensor",
                area_id: "living_room",
              }),
              device_2: mockDevice({
                id: "device_2",
                name: "Climate sensor",
                area_id: "bedroom",
              }),
            },
            areas: {
              living_room: mockArea({
                area_id: "living_room",
                name: "Living Room",
              }),
              bedroom: mockArea({
                area_id: "bedroom",
                name: "Bedroom",
              }),
            },
          }
        )
      ),
      {
        [firstEntityId]: [
          { s: "50", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
        [secondEntityId]: [
          { s: "22", a: { unit_of_measurement: "°C" }, lu: 1_700_000_000 },
        ],
      },
      []
    );

    expect(
      result.line.flatMap((line) => line.data.map(({ name }) => name))
    ).toEqual([
      "Living Room ▸ Climate sensor ▸ Humidity",
      "Bedroom ▸ Climate sensor ▸ Humidity",
    ]);
  });

  it("includes areas for timeline entities from different areas", () => {
    const firstEntityId = "binary_sensor.living_room_door";
    const secondEntityId = "binary_sensor.bedroom_door";

    const result = computeHistory(
      ...historyArgs(
        createMockHass(
          {
            [firstEntityId]: createMockEntityState(firstEntityId, "on"),
            [secondEntityId]: createMockEntityState(secondEntityId, "on"),
          },
          {
            entities: {
              [firstEntityId]: mockEntity({
                entity_id: firstEntityId,
                name: "Door",
                device_id: "device_1",
              }),
              [secondEntityId]: mockEntity({
                entity_id: secondEntityId,
                name: "Door",
                device_id: "device_2",
              }),
            },
            devices: {
              device_1: mockDevice({
                id: "device_1",
                name: "Door sensor",
                area_id: "living_room",
              }),
              device_2: mockDevice({
                id: "device_2",
                name: "Door sensor",
                area_id: "bedroom",
              }),
            },
            areas: {
              living_room: mockArea({
                area_id: "living_room",
                name: "Living Room",
              }),
              bedroom: mockArea({
                area_id: "bedroom",
                name: "Bedroom",
              }),
            },
          }
        )
      ),
      {
        ...binaryHistory(firstEntityId),
        ...binaryHistory(secondEntityId),
      },
      []
    );

    expect(result.timeline.map(({ name }) => name)).toEqual([
      "Living Room ▸ Door sensor ▸ Door",
      "Bedroom ▸ Door sensor ▸ Door",
    ]);
  });

  it("omits the area when all entities are from the same area", () => {
    const firstEntityId = "sensor.living_room_humidity";
    const secondEntityId = "sensor.living_room_temperature";

    const result = computeHistory(
      ...historyArgs(
        createMockHass(
          {
            [firstEntityId]: createMockEntityState(firstEntityId, "50", {
              unit_of_measurement: "%",
            }),
            [secondEntityId]: createMockEntityState(secondEntityId, "22", {
              unit_of_measurement: "°C",
            }),
          },
          {
            entities: {
              [firstEntityId]: mockEntity({
                entity_id: firstEntityId,
                name: "Humidity",
                device_id: "device_1",
                area_id: "living_room",
              }),
              [secondEntityId]: mockEntity({
                entity_id: secondEntityId,
                name: "Temperature",
                device_id: "device_2",
                area_id: "living_room",
              }),
            },
            devices: {
              device_1: mockDevice({
                id: "device_1",
                name: "Climate sensor",
                area_id: "living_room",
              }),
              device_2: mockDevice({
                id: "device_2",
                name: "Thermostat",
                area_id: "living_room",
              }),
            },
            areas: {
              living_room: mockArea({
                area_id: "living_room",
                name: "Living Room",
              }),
            },
          }
        )
      ),
      {
        [firstEntityId]: [
          { s: "50", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
        [secondEntityId]: [
          { s: "22", a: { unit_of_measurement: "°C" }, lu: 1_700_000_000 },
        ],
      },
      []
    );

    expect(
      result.line.flatMap((line) => line.data.map(({ name }) => name))
    ).toEqual(["Climate sensor ▸ Humidity", "Thermostat ▸ Temperature"]);
  });

  it("handles entities across two areas and an unassigned entity", () => {
    const firstEntityId = "sensor.living_room_humidity";
    const secondEntityId = "sensor.bedroom_humidity";
    const thirdEntityId = "sensor.hallway_humidity";

    const result = computeHistory(
      ...historyArgs(
        createMockHass(
          {
            [firstEntityId]: createMockEntityState(firstEntityId, "50", {
              unit_of_measurement: "%",
            }),
            [secondEntityId]: createMockEntityState(secondEntityId, "60", {
              unit_of_measurement: "%",
            }),
            [thirdEntityId]: createMockEntityState(thirdEntityId, "55", {
              unit_of_measurement: "%",
            }),
          },
          {
            entities: {
              [firstEntityId]: mockEntity({
                entity_id: firstEntityId,
                name: "Humidity",
                device_id: "device_1",
              }),
              [secondEntityId]: mockEntity({
                entity_id: secondEntityId,
                name: "Humidity",
                device_id: "device_2",
              }),
              [thirdEntityId]: mockEntity({
                entity_id: thirdEntityId,
                name: "Humidity",
                device_id: "device_3",
              }),
            },
            devices: {
              device_1: mockDevice({
                id: "device_1",
                name: "Climate sensor",
                area_id: "living_room",
              }),
              device_2: mockDevice({
                id: "device_2",
                name: "Climate sensor",
                area_id: "bedroom",
              }),
              device_3: mockDevice({
                id: "device_3",
                name: "Hallway sensor",
              }),
            },
            areas: {
              living_room: mockArea({
                area_id: "living_room",
                name: "Living Room",
              }),
              bedroom: mockArea({
                area_id: "bedroom",
                name: "Bedroom",
              }),
            },
          }
        )
      ),
      {
        [firstEntityId]: [
          { s: "50", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
        [secondEntityId]: [
          { s: "60", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
        [thirdEntityId]: [
          { s: "55", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
      },
      []
    );

    expect(
      result.line.flatMap((line) => line.data.map(({ name }) => name)).sort()
    ).toEqual([
      "Bedroom ▸ Climate sensor ▸ Humidity",
      "Hallway sensor ▸ Humidity",
      "Living Room ▸ Climate sensor ▸ Humidity",
    ]);
  });

  it("does not include areas from timeline entities with empty history", () => {
    const lineEntityId = "sensor.living_room_humidity";
    const timelineEntityId = "binary_sensor.bedroom_door";

    const result = computeHistory(
      ...historyArgs(
        createMockHass(
          {
            [lineEntityId]: createMockEntityState(lineEntityId, "50", {
              unit_of_measurement: "%",
            }),
            [timelineEntityId]: createMockEntityState(timelineEntityId, "on"),
          },
          {
            entities: {
              [lineEntityId]: mockEntity({
                entity_id: lineEntityId,
                name: "Humidity",
                device_id: "device_1",
              }),
              [timelineEntityId]: mockEntity({
                entity_id: timelineEntityId,
                name: "Door",
                device_id: "device_2",
              }),
            },
            devices: {
              device_1: mockDevice({
                id: "device_1",
                name: "Climate sensor",
                area_id: "living_room",
              }),
              device_2: mockDevice({
                id: "device_2",
                name: "Door sensor",
                area_id: "bedroom",
              }),
            },
            areas: {
              living_room: mockArea({
                area_id: "living_room",
                name: "Living Room",
              }),
              bedroom: mockArea({
                area_id: "bedroom",
                name: "Bedroom",
              }),
            },
          }
        )
      ),
      {
        [lineEntityId]: [
          { s: "50", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
        [timelineEntityId]: [],
      },
      []
    );

    expect(result.line[0]?.data[0]?.name).toBe("Climate sensor ▸ Humidity");
    expect(result.timeline).toHaveLength(0);
  });
});

describe("isTimelineEntity", () => {
  it("matches how computeHistory splits timeline and line entities", () => {
    const states = Object.fromEntries(
      (
        [
          ["binary_sensor.door", "on", {}],
          ["light.hallway", "off", {}],
          ["sensor.power", "12", { unit_of_measurement: "W" }],
          ["counter.visits", "3", {}],
          ["climate.bedroom", "heat", {}],
          ["humidifier.bedroom", "on", {}],
          ["water_heater.tank", "eco", {}],
          ["zone.home", "1", {}],
        ] as const
      ).map(([entityId, state, attributes]) => [
        entityId,
        createMockEntityState(entityId, state, attributes),
      ])
    );
    const result = computeHistory(
      ...historyArgs(createMockHass(states)),
      Object.fromEntries(
        Object.values(states).map((stateObj) => [
          stateObj.entity_id,
          [{ s: stateObj.state, a: stateObj.attributes, lu: 1_700_000_000 }],
        ])
      ),
      []
    );
    const timelineIds = result.timeline.map((entity) => entity.entity_id);

    for (const [entityId, stateObj] of Object.entries(states)) {
      expect(
        isTimelineEntity(computeDomain(entityId), stateObj),
        entityId
      ).toBe(timelineIds.includes(entityId));
    }
    expect(timelineIds).toEqual(["binary_sensor.door", "light.hallway"]);
  });
});

describe("mergeHistoryResults", () => {
  it("merges unit-less statistics into the history line of each entity", () => {
    const battery = { unit_of_measurement: "%", device_class: "battery" };
    const states = {
      "sensor.soc_a": createMockEntityState("sensor.soc_a", "50", battery),
      "sensor.soc_b": createMockEntityState("sensor.soc_b", "60", battery),
      "sensor.soc_template": createMockEntityState(
        "sensor.soc_template",
        "55",
        battery
      ),
      "sensor.temperature": createMockEntityState("sensor.temperature", "21", {
        unit_of_measurement: "°C",
        device_class: "temperature",
      }),
    };
    const statisticIds = ["sensor.soc_a", "sensor.soc_b", "sensor.temperature"];
    // Statistics fetched before the entities were loaded have no unit
    const hass = createMockHass(states);
    const ltsResult = convertStatisticsToHistory(
      ...historyArgs(createMockHass()),
      Object.fromEntries(
        statisticIds.map((id) => [
          id,
          [{ start: 1_700_000_000_000, end: 1_700_003_600_000, mean: 50 }],
        ])
      ),
      statisticIds,
      true
    );

    const historyResult = computeHistory(
      ...historyArgs(hass),
      Object.fromEntries(
        Object.values(states).map((stateObj) => [
          stateObj.entity_id,
          [{ s: stateObj.state, a: stateObj.attributes, lu: 1_700_010_000 }],
        ])
      ),
      [],
      true
    );

    expect(
      mergeHistoryResults(
        historyResult,
        ltsResult,
        hass.states,
        hass.entities,
        hass.devices,
        hass.formatEntityName,
        false
      ).line.map(({ unit, data }) => ({
        unit,
        withStatistics: data
          .filter((entity) => entity.statistics?.length)
          .map((entity) => entity.entity_id),
      }))
    ).toEqual([
      { unit: "%", withStatistics: ["sensor.soc_a", "sensor.soc_b"] },
      { unit: "°C", withStatistics: ["sensor.temperature"] },
    ]);
  });
  it("includes areas across history and statistics entities", () => {
    const firstEntityId = "sensor.living_room_humidity";
    const secondEntityId = "sensor.bedroom_humidity";

    const states = {
      [firstEntityId]: createMockEntityState(firstEntityId, "50", {
        unit_of_measurement: "%",
      }),
      [secondEntityId]: createMockEntityState(secondEntityId, "60", {
        unit_of_measurement: "%",
      }),
    };

    const hass = createMockHass(states, {
      entities: {
        [firstEntityId]: mockEntity({
          entity_id: firstEntityId,
          name: "Humidity",
          device_id: "device_1",
        }),
        [secondEntityId]: mockEntity({
          entity_id: secondEntityId,
          name: "Humidity",
          device_id: "device_2",
        }),
      },
      devices: {
        device_1: mockDevice({
          id: "device_1",
          name: "Climate sensor",
          area_id: "living_room",
        }),
        device_2: mockDevice({
          id: "device_2",
          name: "Climate sensor",
          area_id: "bedroom",
        }),
      },
      areas: {
        living_room: mockArea({
          area_id: "living_room",
          name: "Living Room",
        }),
        bedroom: mockArea({
          area_id: "bedroom",
          name: "Bedroom",
        }),
      },
    });

    const historyResult = computeHistory(
      ...historyArgs(hass),
      {
        [firstEntityId]: [
          { s: "50", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
      },
      []
    );

    const ltsResult = convertStatisticsToHistory(
      ...historyArgs(hass),
      {
        [secondEntityId]: [
          {
            start: 1_700_000_000_000,
            end: 1_700_003_600_000,
            mean: 60,
          },
        ],
      },
      [secondEntityId],
      true
    );

    const merged = mergeHistoryResults(
      historyResult,
      ltsResult,
      hass.states,
      hass.entities,
      hass.devices,
      hass.formatEntityName,
      false
    );

    expect(
      merged.line.flatMap((item) => item.data.map(({ name }) => name)).sort()
    ).toEqual([
      "Bedroom ▸ Climate sensor ▸ Humidity",
      "Living Room ▸ Climate sensor ▸ Humidity",
    ]);
  });

  it("keeps area prefixes across merged history and timeline entities", () => {
    const lineEntityId = "sensor.living_room_humidity";
    const timelineEntityId = "binary_sensor.bedroom_door";

    const hass = createMockHass(
      {
        [lineEntityId]: createMockEntityState(lineEntityId, "50", {
          unit_of_measurement: "%",
        }),
        [timelineEntityId]: createMockEntityState(timelineEntityId, "on"),
      },
      {
        entities: {
          [lineEntityId]: mockEntity({
            entity_id: lineEntityId,
            name: "Humidity",
            device_id: "device_1",
          }),
          [timelineEntityId]: mockEntity({
            entity_id: timelineEntityId,
            name: "Door",
            device_id: "device_2",
          }),
        },
        devices: {
          device_1: mockDevice({
            id: "device_1",
            name: "Climate sensor",
            area_id: "living_room",
          }),
          device_2: mockDevice({
            id: "device_2",
            name: "Door sensor",
            area_id: "bedroom",
          }),
        },
        areas: {
          living_room: mockArea({
            area_id: "living_room",
            name: "Living Room",
          }),
          bedroom: mockArea({
            area_id: "bedroom",
            name: "Bedroom",
          }),
        },
      }
    );

    const historyResult = computeHistory(
      ...historyArgs(hass),
      {
        [lineEntityId]: [
          { s: "50", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
        [timelineEntityId]: binaryHistory(timelineEntityId)[timelineEntityId],
      },
      []
    );

    const statsHass = createMockHass();

    const ltsResult = convertStatisticsToHistory(
      ...historyArgs(statsHass),
      {},
      [],
      true
    );

    const mergeHass = createMockHass();

    const merged = mergeHistoryResults(
      historyResult,
      ltsResult,
      mergeHass.states,
      mergeHass.entities,
      mergeHass.devices,
      mergeHass.formatEntityName,
      false
    );

    expect(merged.line[0].data[0].name).toBe(
      "Living Room ▸ Climate sensor ▸ Humidity"
    );
    expect(merged.timeline[0].name).toBe("Bedroom ▸ Door sensor ▸ Door");
  });

  it("does not mutate the original history result when renaming series", () => {
    const firstEntityId = "sensor.living_room_humidity";
    const secondEntityId = "sensor.bedroom_temperature";

    const hass = createMockHass(
      {
        [firstEntityId]: createMockEntityState(firstEntityId, "50", {
          unit_of_measurement: "%",
        }),
        [secondEntityId]: createMockEntityState(secondEntityId, "21", {
          unit_of_measurement: "°C",
        }),
      },
      {
        entities: {
          [firstEntityId]: mockEntity({
            entity_id: firstEntityId,
            name: "Humidity",
            device_id: "device_1",
          }),
          [secondEntityId]: mockEntity({
            entity_id: secondEntityId,
            name: "Temperature",
            device_id: "device_2",
          }),
        },
        devices: {
          device_1: mockDevice({
            id: "device_1",
            name: "Climate sensor",
            area_id: "living_room",
          }),
          device_2: mockDevice({
            id: "device_2",
            name: "Climate sensor",
            area_id: "bedroom",
          }),
        },
        areas: {
          living_room: mockArea({
            area_id: "living_room",
            name: "Living Room",
          }),
          bedroom: mockArea({
            area_id: "bedroom",
            name: "Bedroom",
          }),
        },
      }
    );

    const historyResult = computeHistory(
      ...historyArgs(hass),
      {
        [firstEntityId]: [
          { s: "50", a: { unit_of_measurement: "%" }, lu: 1_700_000_000 },
        ],
      },
      []
    );

    const originalName = historyResult.line[0].data[0].name;

    const ltsResult = convertStatisticsToHistory(
      ...historyArgs(hass),
      {
        [secondEntityId]: [
          {
            start: 1_700_000_000_000,
            end: 1_700_003_600_000,
            mean: 21,
          },
        ],
      },
      [secondEntityId],
      true
    );

    const merged = mergeHistoryResults(
      historyResult,
      ltsResult,
      hass.states,
      hass.entities,
      hass.devices,
      hass.formatEntityName,
      false
    );

    expect(historyResult.line[0].data[0].name).toBe(originalName);
    expect(merged.line.find((item) => item.unit === "%")?.data[0].name).toBe(
      "Living Room ▸ Climate sensor ▸ Humidity"
    );
  });
});
describe("convertStatisticsToHistory without an entity", () => {
  const statisticId = "example:outdoor_temperature";
  const statistics = {
    [statisticId]: [
      { start: 1_700_000_000_000, end: 1_700_003_600_000, mean: 12.5 },
      { start: 1_700_003_600_000, end: 1_700_007_200_000, mean: 13.5 },
    ],
  };

  it("takes name and unit of an external statistic from its metadata", () => {
    const result = convertStatisticsToHistory(
      ...historyArgs(createMockHass()),
      statistics,
      [statisticId],
      true,
      {
        [statisticId]: {
          statistic_id: statisticId,
          source: "example",
          name: "Outdoor temperature",
          statistics_unit_of_measurement: "°C",
          has_sum: false,
          mean_type: StatisticMeanType.ARITHMETIC,
          unit_class: "temperature",
        },
      }
    );

    expect(result.line).toHaveLength(1);
    expect(result.line[0].unit).toBe("°C");
    expect(result.line[0].data.map(({ name }) => name)).toEqual([
      "Outdoor temperature",
    ]);
  });

  it("keeps a removed entity in one chart with its state history", () => {
    // The entity is gone from hass.states, but its recent states are recorded
    const entityId = "sensor.removed_temperature";
    const temperature = {
      unit_of_measurement: "°C",
      device_class: "temperature",
    };

    const historyResult = computeHistory(
      ...historyArgs(createMockHass()),
      { [entityId]: [{ s: "21", a: temperature, lu: 1_700_010_000 }] },
      [],
      true
    );
    const ltsResult = convertStatisticsToHistory(
      ...historyArgs(createMockHass()),
      {
        [entityId]: [
          { start: 1_700_000_000_000, end: 1_700_003_600_000, mean: 20 },
        ],
      },
      [entityId],
      true,
      {
        [entityId]: {
          statistic_id: entityId,
          source: "recorder",
          name: null,
          statistics_unit_of_measurement: "°C",
          has_sum: false,
          mean_type: StatisticMeanType.ARITHMETIC,
          unit_class: "temperature",
        },
      }
    );

    const mergeHass = createMockHass();

    const merged = mergeHistoryResults(
      historyResult,
      ltsResult,
      mergeHass.states,
      mergeHass.entities,
      mergeHass.devices,
      mergeHass.formatEntityName,
      false
    );

    expect(merged.line).toHaveLength(1);
    expect(merged.line[0].unit).toBe("°C");
    expect(merged.line[0].data.map(({ entity_id }) => entity_id)).toEqual([
      entityId,
    ]);
  });

  it("keeps the ID and no unit without metadata", () => {
    const result = convertStatisticsToHistory(
      ...historyArgs(createMockHass()),
      statistics,
      [statisticId],
      true
    );

    expect(result.line).toHaveLength(1);
    expect(result.line[0].unit).toBe(" ");
    expect(result.line[0].data[0].name).not.toBe("Outdoor temperature");
  });
});
