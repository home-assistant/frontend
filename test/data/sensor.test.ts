import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import { parseDateSensorState } from "../../src/data/sensor";

const sensor = (state: string, deviceClass?: string) =>
  ({
    entity_id: "sensor.test",
    state,
    attributes: { device_class: deviceClass },
  }) as HassEntityState;

describe("parseDateSensorState", () => {
  it("parses a date sensor state as midnight UTC", () => {
    expect(parseDateSensorState(sensor("2026-12-03", "date"))).toEqual(
      new Date("2026-12-03T00:00:00Z")
    );
  });

  it.each([
    ["2026-12-03", "timestamp"],
    ["2026-12-03", undefined],
    ["2026-02-31", "date"],
    ["2026-12-03T10:00:00+00:00", "date"],
    ["unknown", "date"],
    ["unavailable", "date"],
  ])("returns undefined for %s with device class %s", (state, deviceClass) => {
    expect(parseDateSensorState(sensor(state, deviceClass))).toBeUndefined();
  });
});
