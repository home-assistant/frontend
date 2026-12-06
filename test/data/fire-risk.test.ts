import { describe, expect, it } from "vitest";
import type {
  FireRiskEntity,
  FireRiskEntityAttributes,
} from "../../src/data/fire-risk";
import {
  isFireRiskLevel,
  getFireRiskColor,
  getFireRiskLocation,
  isFireRiskAvailable,
  getFireWeatherIndex,
  isFireRiskEntity,
} from "../../src/data/fire-risk";

const createEntity = (
  state = "high",
  attributes: FireRiskEntityAttributes = {}
): FireRiskEntity => ({
  entity_id: "sensor.smhi_fire_risk",
  state,
  attributes,
  last_changed: "2026-12-06T12:00:00Z",
  last_updated: "2026-12-06T12:00:00Z",
  context: {
    id: "test-context",
    parent_id: null,
    user_id: null,
  },
});

describe("isFireRiskLevel", () => {
  it.each(["very_low", "low", "moderate", "high", "very_high", "extreme"])(
    "accepts valid risk level %s",
    (level) => {
      expect(isFireRiskLevel(level)).toBe(true);
    }
  );

  it.each([
    "unknown",
    "unavailable",
    "invalid",
    "HIGH",
    "constructor",
    "",
    undefined,
    null,
    3,
  ])("rejects invalid risk level %s", (level) => {
    expect(isFireRiskLevel(level)).toBe(false);
  });
});

describe("getFireRiskColor", () => {
  it.each([
    ["very_low", "#2563eb"],
    ["low", "#22c55e"],
    ["moderate", "#eab308"],
    ["high", "#f97316"],
    ["very_high", "#dc2626"],
    ["extreme", "#991b1b"],
  ])("returns the correct color for %s", (level, color) => {
    expect(getFireRiskColor(level)).toBe(color);
  });

  it.each(["unknown", "unavailable", "invalid", undefined, null])(
    "returns a neutral color for %s",
    (level) => {
      expect(getFireRiskColor(level)).toBe("#9ca3af");
    }
  );
});

describe("getFireRiskLocation", () => {
  it("returns valid coordinates", () => {
    const entity = createEntity("high", {
      latitude: 57.7089,
      longitude: 11.9746,
    });

    expect(getFireRiskLocation(entity)).toEqual({
      latitude: 57.7089,
      longitude: 11.9746,
    });
  });

  it("accepts zero coordinates", () => {
    const entity = createEntity("high", {
      latitude: 0,
      longitude: 0,
    });

    expect(getFireRiskLocation(entity)).toEqual({
      latitude: 0,
      longitude: 0,
    });
  });

  it.each([
    [90, 180],
    [-90, -180],
  ])("accepts boundary coordinates (%s, %s)", (latitude, longitude) => {
    const entity = createEntity("high", { latitude, longitude });

    expect(getFireRiskLocation(entity)).toEqual({
      latitude,
      longitude,
    });
  });

  it.each([
    [91, 0],
    [-91, 0],
    [0, 181],
    [0, -181],
    [NaN, 0],
    [0, NaN],
    [Infinity, 0],
    [0, -Infinity],
    [undefined, 0],
    [0, undefined],
  ])("rejects invalid coordinates (%s, %s)", (latitude, longitude) => {
    const entity = createEntity("high", { latitude, longitude });

    expect(getFireRiskLocation(entity)).toBeUndefined();
  });

  it("handles a missing entity", () => {
    expect(getFireRiskLocation(undefined)).toBeUndefined();
  });

  it("preserves valid coordinates when risk data is unavailable", () => {
    const entity = createEntity("unavailable", {
      latitude: 57.7089,
      longitude: 11.9746,
    });

    expect(getFireRiskLocation(entity)).toEqual({
      latitude: 57.7089,
      longitude: 11.9746,
    });
  });
});

describe("isFireRiskAvailable", () => {
  it("accepts an available entity", () => {
    expect(isFireRiskAvailable(createEntity("high"))).toBe(true);
  });

  it.each(["unknown", "unavailable"])(
    "rejects an entity with state %s",
    (state) => {
      expect(isFireRiskAvailable(createEntity(state))).toBe(false);
    }
  );

  it("rejects a missing entity", () => {
    expect(isFireRiskAvailable(undefined)).toBe(false);
  });
});

describe("getFireWeatherIndex", () => {
  it.each([0, 10, 25.4, 100])(
    "returns a valid fire weather index %s",
    (index) => {
      const entity = createEntity("high", {
        fire_weather_index: index,
      });

      expect(getFireWeatherIndex(entity)).toBe(index);
    }
  );

  it.each([-1, NaN, Infinity, -Infinity, null, undefined])(
    "rejects an invalid fire weather index %s",
    (index) => {
      const entity = createEntity("high", {
        fire_weather_index: index,
      });

      expect(getFireWeatherIndex(entity)).toBeUndefined();
    }
  );

  it.each(["unknown", "unavailable"])(
    "does not return stale data when the state is %s",
    (state) => {
      const entity = createEntity(state, {
        fire_weather_index: 25.4,
      });

      expect(getFireWeatherIndex(entity)).toBeUndefined();
    }
  );

  it("handles a missing entity", () => {
    expect(getFireWeatherIndex(undefined)).toBeUndefined();
  });
});

describe("isFireRiskEntity", () => {
  const validOptions = [
    "very_low",
    "low",
    "moderate",
    "high",
    "very_high",
    "extreme",
  ];

  const validAttributes = {
    device_class: "enum",
    options: validOptions,
  };

  it("accepts a valid fire risk sensor", () => {
    expect(isFireRiskEntity(createEntity("high", validAttributes))).toBe(true);
  });

  it("accepts an unavailable fire risk sensor", () => {
    expect(isFireRiskEntity(createEntity("unavailable", validAttributes))).toBe(
      true
    );
  });

  it("accepts an unknown fire risk sensor", () => {
    expect(isFireRiskEntity(createEntity("unknown", validAttributes))).toBe(
      true
    );
  });

  it("accepts risk options in a different order", () => {
    expect(
      isFireRiskEntity(
        createEntity("high", {
          ...validAttributes,
          options: [...validOptions].reverse(),
        })
      )
    ).toBe(true);
  });

  it("rejects entities outside the sensor domain", () => {
    const entity = {
      ...createEntity("high", validAttributes),
      entity_id: "input_select.fire_risk",
    };

    expect(isFireRiskEntity(entity)).toBe(false);
  });

  it("rejects sensors with another device class", () => {
    expect(
      isFireRiskEntity(
        createEntity("high", {
          ...validAttributes,
          device_class: "temperature",
        })
      )
    ).toBe(false);
  });

  it("rejects sensors without options", () => {
    expect(
      isFireRiskEntity(createEntity("high", { device_class: "enum" }))
    ).toBe(false);
  });

  it("rejects sensors with missing risk options", () => {
    expect(
      isFireRiskEntity(
        createEntity("high", {
          ...validAttributes,
          options: validOptions.slice(0, -1),
        })
      )
    ).toBe(false);
  });

  it("rejects sensors with additional risk options", () => {
    expect(
      isFireRiskEntity(
        createEntity("high", {
          ...validAttributes,
          options: [...validOptions, "invalid"],
        })
      )
    ).toBe(false);
  });

  it("rejects sensors with duplicate risk options", () => {
    expect(
      isFireRiskEntity(
        createEntity("high", {
          ...validAttributes,
          options: [...validOptions.slice(0, -1), "high"],
        })
      )
    ).toBe(false);
  });

  it("rejects sensors with invalid risk options", () => {
    expect(
      isFireRiskEntity(
        createEntity("high", {
          ...validAttributes,
          options: [...validOptions.slice(0, -1), "invalid"],
        })
      )
    ).toBe(false);
  });
});
