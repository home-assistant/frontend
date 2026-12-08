import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import {
  hasDateState,
  parseDateState,
} from "../../../src/common/entity/parse_date_state";

const entity = (
  entityId: string,
  state: string,
  attributes: Record<string, unknown> = {}
) => ({ entity_id: entityId, state, attributes }) as HassEntityState;

const sensor = (state: string, deviceClass?: string) =>
  entity("sensor.test", state, { device_class: deviceClass });

const helper = (state: string, hasDate: boolean, hasTime: boolean) =>
  entity("input_datetime.test", state, {
    has_date: hasDate,
    has_time: hasTime,
  });

// A date state is shown as a calendar day, and can be shown relative to
// today. An entity that also has a time must not be treated as one, or its
// time is dropped.
describe("hasDateState", () => {
  it.each([
    ["date sensor", sensor("2026-12-03", "date")],
    ["date entity", entity("date.test", "2026-12-03")],
    ["date only helper", helper("2026-12-03", true, false)],
  ])("is true for a %s", (_name, stateObj) => {
    expect(hasDateState(stateObj)).toBe(true);
  });

  it.each([
    ["timestamp sensor", sensor("2026-12-03T10:00:00+00:00", "timestamp")],
    ["sensor without device class", sensor("2026-12-03")],
    ["helper with date and time", helper("2026-12-03 10:00:00", true, true)],
    ["time only helper", helper("10:00:00", false, true)],
    ["datetime entity", entity("datetime.test", "2026-12-03T10:00:00+00:00")],
    [
      "other domain with a date device class",
      entity("binary_sensor.test", "on", { device_class: "date" }),
    ],
  ])("is false for a %s", (_name, stateObj) => {
    expect(hasDateState(stateObj)).toBe(false);
  });
});

describe("parseDateState", () => {
  it.each([
    ["date sensor", sensor("2026-12-03", "date")],
    ["date entity", entity("date.test", "2026-12-03")],
    ["date only helper", helper("2026-12-03", true, false)],
  ])("parses the state of a %s as midnight UTC", (_name, stateObj) => {
    expect(parseDateState(stateObj)).toEqual(new Date("2026-12-03T00:00:00Z"));
  });

  it.each([
    ["2026-12-03", "timestamp"],
    ["2026-12-03", undefined],
    ["2026-02-31", "date"],
    ["2026-12-03T10:00:00+00:00", "date"],
    ["unknown", "date"],
    ["unavailable", "date"],
  ])("returns undefined for %s with device class %s", (state, deviceClass) => {
    expect(parseDateState(sensor(state, deviceClass))).toBeUndefined();
  });

  it.each([
    entity("date.test", "unknown"),
    helper("2026-12-03 10:00:00", true, true),
    helper("unknown", true, false),
  ])("returns undefined for $entity_id with state $state", (stateObj) => {
    expect(parseDateState(stateObj)).toBeUndefined();
  });
});
