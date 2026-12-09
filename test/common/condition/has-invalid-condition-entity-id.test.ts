import { describe, expect, it } from "vitest";
import { hasInvalidConditionEntityId } from "../../../src/common/condition/has-invalid-condition-entity-id";

const stateCondition = (entityId: unknown) => ({
  condition: "state",
  entity_id: entityId,
  state: "on",
});

describe("hasInvalidConditionEntityId", () => {
  it.each([
    ["sensor.incomplete_sensor_name_"],
    ["light."],
    ["light__test.kitchen"],
    [["light.kitchen", "sensor._incomplete"]],
    [null],
  ])("rejects a malformed entity reference (%j)", (entityId) => {
    expect(hasInvalidConditionEntityId(stateCondition(entityId))).toBe(true);
  });

  it.each([
    ["sensor.completed_sensor_name"],
    ["sensor.object__id"],
    ["0123456789abcdef0123456789abcdef"],
    ["light.kitchen, sensor.temperature"],
    [["light.kitchen", "sensor.temperature"]],
  ])("accepts a supported entity reference (%j)", (entityId) => {
    expect(hasInvalidConditionEntityId(stateCondition(entityId))).toBe(false);
  });

  it("finds malformed numeric state references inside logical conditions", () => {
    const numericState = {
      condition: "numeric_state",
      entity_id: "sensor.temperature_",
      above: 25,
    };
    expect(
      hasInvalidConditionEntityId({
        condition: "and",
        conditions: [{ or: [numericState] }],
      })
    ).toBe(true);
    expect(hasInvalidConditionEntityId({ condition: [numericState] })).toBe(
      true
    );
  });

  it("leaves integration-specific fields for Core to validate", () => {
    expect(
      hasInvalidConditionEntityId({
        condition: "example.custom_condition",
        entity_id: "integration-specific-value",
      })
    ).toBe(false);
  });
});
