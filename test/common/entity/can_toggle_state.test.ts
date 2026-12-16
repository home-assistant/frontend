import { assert, describe, it } from "vitest";

import { canToggleState } from "../../../src/common/entity/can_toggle_state";
import { ClimateEntityFeature } from "../../../src/data/climate";
import { ValveEntityFeature } from "../../../src/data/valve";

describe("canToggleState", () => {
  const services: any = {
    light: {
      turn_on: null, // Service keys only need to be present for test
      turn_off: null,
    },
    valve: {
      open_valve: null,
      close_valve: null,
    },
  };
  const states: any = {
    "light.bla": { entity_id: "light.bla" },
    "light.test": { entity_id: "light.test" },
  };

  it("Detects lights toggle", () => {
    const stateObj: any = {
      entity_id: "light.bla",
      state: "on",
    };
    assert.isTrue(canToggleState(states, services, stateObj));
  });

  it("Detects group with toggle", () => {
    const stateObj: any = {
      entity_id: "group.bla",
      state: "on",
      attributes: {
        entity_id: ["light.bla", "light.test"],
      },
    };

    assert.isTrue(canToggleState(states, services, stateObj));
  });

  it("Detects group without toggle", () => {
    const stateObj: any = {
      entity_id: "group.devices",
      state: "home",
    };
    assert.isFalse(canToggleState(states, services, stateObj));
  });

  it("Detects climate with toggle", () => {
    const stateObj: any = {
      entity_id: "climate.bla",
      attributes: {
        supported_features:
          ClimateEntityFeature.TURN_ON + ClimateEntityFeature.TURN_OFF,
      },
    };
    assert.isTrue(canToggleState(states, services, stateObj));
  });

  it("Detects climate without toggle", () => {
    const stateObj: any = {
      entity_id: "climate.bla",
      attributes: {
        supported_features: 0,
      },
    };
    assert.isFalse(canToggleState(states, services, stateObj));
  });

  it("Detects valve with toggle", () => {
    const stateObj: any = {
      entity_id: "valve.bla",
      attributes: {
        supported_features: ValveEntityFeature.OPEN + ValveEntityFeature.CLOSE,
      },
    };
    assert.isTrue(canToggleState(states, services, stateObj));
  });

  it("Detects valve without toggle", () => {
    const stateObj: any = {
      entity_id: "valve.bla",
      attributes: {
        supported_features: ValveEntityFeature.SET_POSITION,
      },
    };
    assert.isFalse(canToggleState(states, services, stateObj));
  });

  it("Detects group with missing entity", () => {
    const stateObj: any = {
      entity_id: "group.bla",
      state: "on",
      attributes: {
        entity_id: ["light.non_existing"],
      },
    };

    assert.isFalse(canToggleState(states, services, stateObj));
  });

  it("Detects group with off state", () => {
    const stateObj: any = {
      entity_id: "group.bla",
      state: "off",
      attributes: {
        entity_id: ["light.test"],
      },
    };

    assert.isTrue(canToggleState(states, services, stateObj));
  });
});
