import { describe, expect, it } from "vitest";
import {
  getEntityAreaId,
  getEntityContext,
} from "../../../../src/common/entity/context/get_entity_context";
import type { HomeAssistant } from "../../../../src/types";
import {
  mockArea,
  mockDevice,
  mockEntity,
  mockFloor,
  mockStateObj,
} from "./context-mock";

describe("getEntityContext", () => {
  it("should return the correct context when the entity exists without device or area", () => {
    const entity = mockEntity({
      entity_id: "light.living_room",
    });
    const stateObj = mockStateObj({
      entity_id: "light.living_room",
    });
    const hass = {
      entities: {
        "light.living_room": entity,
      },
      devices: {},
      areas: {},
      floors: {},
    } as unknown as HomeAssistant;

    const result = getEntityContext(
      stateObj,
      hass.entities,
      hass.devices,
      hass.areas,
      hass.floors
    );

    expect(result).toEqual({
      entity,
      device: null,
      parentDevice: null,
      area: null,
      floor: null,
    });
  });

  it("should return the correct context when the entity has a device and area", () => {
    const entity = mockEntity({
      entity_id: "light.living_room",
      device_id: "device_1",
    });
    const device = mockDevice({
      id: "device_1",
      area_id: "area_1",
    });
    const area = mockArea({
      area_id: "area_1",
      floor_id: "floor_1",
    });
    const floor = mockFloor({
      floor_id: "floor_1",
    });
    const stateObj = mockStateObj({
      entity_id: "light.living_room",
    });

    const hass = {
      entities: {
        "light.living_room": entity,
      },
      devices: {
        device_1: device,
      },
      areas: {
        area_1: area,
      },
      floors: {
        floor_1: floor,
      },
    } as unknown as HomeAssistant;

    const result = getEntityContext(
      stateObj,
      hass.entities,
      hass.devices,
      hass.areas,
      hass.floors
    );

    expect(result).toEqual({
      entity,
      device,
      parentDevice: null,
      area,
      floor,
    });
  });

  it("should inherit the parent device's area for an entity on a child device", () => {
    const entity = mockEntity({
      entity_id: "switch.outlet_1",
      device_id: "child_1",
    });
    const childDevice = mockDevice({
      id: "child_1",
      parent_device_id: "parent_1",
    });
    const parentDevice = mockDevice({
      id: "parent_1",
      area_id: "area_1",
    });
    const area = mockArea({
      area_id: "area_1",
      floor_id: "floor_1",
    });
    const floor = mockFloor({
      floor_id: "floor_1",
    });
    const stateObj = mockStateObj({
      entity_id: "switch.outlet_1",
    });

    const hass = {
      entities: {
        "switch.outlet_1": entity,
      },
      devices: {
        child_1: childDevice,
        parent_1: parentDevice,
      },
      areas: {
        area_1: area,
      },
      floors: {
        floor_1: floor,
      },
    } as unknown as HomeAssistant;

    const result = getEntityContext(
      stateObj,
      hass.entities,
      hass.devices,
      hass.areas,
      hass.floors
    );

    expect(result).toEqual({
      entity,
      device: childDevice,
      parentDevice,
      area,
      floor,
    });
  });

  it("should return the correct context when the entity has an area but no device", () => {
    const entity = mockEntity({
      entity_id: "sensor.kitchen",
      area_id: "area_2",
    });
    const area = mockArea({ area_id: "area_2", floor_id: "floor_2" });
    const floor = mockFloor({ floor_id: "floor_2" });
    const stateObj = mockStateObj({
      entity_id: "sensor.kitchen",
    });

    const hass = {
      entities: {
        "sensor.kitchen": entity,
      },
      devices: {},
      areas: {
        area_2: area,
      },
      floors: {
        floor_2: floor,
      },
    } as unknown as HomeAssistant;

    const result = getEntityContext(
      stateObj,
      hass.entities,
      hass.devices,
      hass.areas,
      hass.floors
    );

    expect(result).toEqual({
      entity,
      device: null,
      parentDevice: null,
      area,
      floor,
    });
  });

  it("should return null for floor if area does not have a floor_id", () => {
    const entity = mockEntity({
      entity_id: "sensor.bedroom",
      area_id: "area_3",
    });
    const area = mockArea({
      area_id: "area_3",
    });
    const stateObj = mockStateObj({
      entity_id: "sensor.bedroom",
    });

    const hass = {
      entities: {
        "sensor.bedroom": entity,
      },
      devices: {},
      areas: {
        area_3: area,
      },
      floors: {},
    } as unknown as HomeAssistant;

    const result = getEntityContext(
      stateObj,
      hass.entities,
      hass.devices,
      hass.areas,
      hass.floors
    );

    expect(result).toEqual({
      entity,
      device: null,
      parentDevice: null,
      area,
      floor: null,
    });
  });

  it("should not resolve a parent device for an entity on a main device", () => {
    const entity = mockEntity({
      entity_id: "switch.strip",
      device_id: "parent_1",
    });
    const parentDevice = mockDevice({
      id: "parent_1",
    });
    const stateObj = mockStateObj({
      entity_id: "switch.strip",
    });

    const result = getEntityContext(
      stateObj,
      { "switch.strip": entity },
      { parent_1: parentDevice },
      {},
      {}
    );

    expect(result).toEqual({
      entity,
      device: parentDevice,
      parentDevice: null,
      area: null,
      floor: null,
    });
  });
});

describe("getEntityAreaId", () => {
  const devices = {
    device_1: mockDevice({ id: "device_1", area_id: "living_room" }),
    device_2: mockDevice({
      id: "device_2",
      area_id: null,
      parent_device_id: "device_1",
    }),
  } as unknown as HomeAssistant["devices"];

  it("prefers the entity's own area over its device's area", () => {
    const entities = {
      "binary_sensor.motion": mockEntity({
        entity_id: "binary_sensor.motion",
        device_id: "device_1",
        area_id: "bedroom",
      }),
    } as unknown as HomeAssistant["entities"];

    expect(getEntityAreaId("binary_sensor.motion", entities, devices)).toBe(
      "bedroom"
    );
  });

  it("falls back to the device's area, then its parent device's", () => {
    const entities = {
      "binary_sensor.motion": mockEntity({
        entity_id: "binary_sensor.motion",
        device_id: "device_1",
      }),
      "binary_sensor.child": mockEntity({
        entity_id: "binary_sensor.child",
        device_id: "device_2",
      }),
    } as unknown as HomeAssistant["entities"];

    expect(getEntityAreaId("binary_sensor.motion", entities, devices)).toBe(
      "living_room"
    );
    expect(getEntityAreaId("binary_sensor.child", entities, devices)).toBe(
      "living_room"
    );
  });

  it("returns undefined for an unknown entity or one without an area", () => {
    const entities = {
      "binary_sensor.motion": mockEntity({ entity_id: "binary_sensor.motion" }),
    } as unknown as HomeAssistant["entities"];

    expect(getEntityAreaId("binary_sensor.missing", entities, devices)).toBe(
      undefined
    );
    expect(getEntityAreaId("binary_sensor.motion", entities, devices)).toBe(
      undefined
    );
  });
});
