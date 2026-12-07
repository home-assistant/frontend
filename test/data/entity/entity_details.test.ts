import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it, vi } from "vitest";
import {
  computeEntityDetails,
  formatDisplayAttributeValue,
  formatRawAttributeValue,
} from "../../../src/data/entity/entity_details";

describe("formatRawAttributeValue", () => {
  it("shows scalars as stored", () => {
    expect(formatRawAttributeValue(21.5)).toBe("21.5");
    expect(formatRawAttributeValue(false)).toBe("false");
    expect(formatRawAttributeValue(null)).toBe("null");
  });

  it("joins lists of plain values and keeps null entries visible", () => {
    expect(formatRawAttributeValue(["heat", "cool"])).toBe("heat, cool");
    expect(formatRawAttributeValue([null, "x"])).toBe("null, x");
    expect(formatRawAttributeValue([null])).toBe("null");
  });

  it("dumps objects and lists of objects as YAML", () => {
    expect(formatRawAttributeValue({ a: 1 })).toBe("a: 1");
    expect(formatRawAttributeValue([{ a: 1 }])).toBe("- a: 1");
  });
});

describe("formatDisplayAttributeValue", () => {
  const climate = {
    entity_id: "climate.hall",
    state: "heat",
    attributes: { hvac_modes: ["heat", "off"], temperature: 21 },
  } as unknown as HassEntityState;

  const formatters = {
    formatEntityState: vi.fn((_s, value: string) => `state:${value}`),
    formatEntityAttributeValue: vi.fn(() => "21 °C"),
  } as any;

  it("translates each option of an options list", () => {
    expect(formatDisplayAttributeValue(climate, "hvac_modes", formatters)).toBe(
      "state:heat, state:off"
    );
  });

  it("uses the attribute formatter for everything else", () => {
    expect(
      formatDisplayAttributeValue(climate, "temperature", formatters)
    ).toBe("21 °C");
  });
});

describe("computeEntityDetails", () => {
  const stateObj = {
    entity_id: "light.kitchen",
    state: "on",
    last_changed: "2026-12-07T10:00:00.000Z",
    last_updated: "2026-12-07T10:00:00.000Z",
    attributes: { brightness: 100, entity_id: ["light.a"] },
  } as unknown as HassEntityState;

  const formatters = {
    formatEntityState: vi.fn(() => "On"),
    formatEntityAttributeName: vi.fn((_s, name: string) => name),
    formatEntityAttributeValue: vi.fn(),
  } as any;

  const compute = (registries: any) =>
    computeEntityDetails(
      stateObj,
      formatters,
      (key: string) => key,
      { language: "en" } as any,
      { time_zone: "UTC" } as any,
      registries
    );

  const find = (rows: { key: string }[], key: string) =>
    rows.find((row) => row.key === key) as any;

  it("inherits the area of the parent device", () => {
    const details = compute({
      entities: {
        "light.kitchen": { entity_id: "light.kitchen", device_id: "child" },
      },
      devices: {
        child: { id: "child", name: "Child", parent_device_id: "parent" },
        parent: { id: "parent", name: "Parent", area_id: "kitchen" },
      },
      areas: { kitchen: { area_id: "kitchen", name: "Kitchen" } },
    });

    const area = find(details.entity, "area");

    expect(area.value).toBe("Kitchen");
    expect(area.rawValue).toBe("kitchen");
    expect(area.href).toBe("/config/areas/area/kitchen");
  });

  it("names an unnamed device with the fallback label", () => {
    const details = compute({
      entities: {
        "light.kitchen": { entity_id: "light.kitchen", device_id: "d1" },
      },
      devices: { d1: { id: "d1", entry_type: null } },
      areas: {},
    });

    const device = find(details.entity, "device");

    expect(device.value).toBeTruthy();
    expect(device.rawValue).toBe("d1");
  });

  it("links timestamps to History", () => {
    const details = compute({ entities: {}, devices: {}, areas: {} });

    expect(find(details.entity, "last_changed").href).toMatch(
      /^\/history\?entity_id=light\.kitchen/
    );
  });

  it("leaves out the History link for a timestamp that can't be parsed", () => {
    const details = computeEntityDetails(
      { ...stateObj, last_changed: "", last_updated: "nope" },
      formatters,
      (key: string) => key,
      { language: "en" } as any,
      { time_zone: "UTC" } as any,
      { entities: {}, devices: {}, areas: {} } as any
    );

    expect(find(details.entity, "last_changed").href).toBeUndefined();
    expect(find(details.entity, "last_updated").value).toBe("nope");
  });

  it("keeps an attribute named entity_id apart from the entity row", () => {
    const details = compute({ entities: {}, devices: {}, areas: {} });

    expect(find(details.entity, "entity_id").rawValue).toBe("light.kitchen");
    expect(find(details.attributes, "entity_id").rawValue).toBe("light.a");
  });
});
