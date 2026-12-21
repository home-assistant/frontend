import type { HassServices } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import {
  getPastePerformAction,
  getServiceActionTarget,
  isPerformActionConfig,
  performActionToServiceAction,
  replacePerformAction,
  serviceActionToPerformAction,
} from "../../../../../src/panels/lovelace/editor/perform-action/perform-action-config";

describe("perform action config", () => {
  it("converts to a script action and back", () => {
    const config = {
      action: "perform-action" as const,
      perform_action: "light.turn_on",
      data: { brightness: 100 },
      target: { entity_id: "light.kitchen" },
      confirmation: { text: "Sure?" },
    };
    const action = performActionToServiceAction(config);
    expect(action).toEqual({
      action: "light.turn_on",
      data: { brightness: 100 },
      target: { entity_id: "light.kitchen" },
    });
    expect(serviceActionToPerformAction(action, config)).toEqual(config);
  });

  it("migrates legacy keys", () => {
    const legacy = {
      action: "call-service" as const,
      service: "light.turn_on",
      service_data: { brightness: 100 },
      perform_action: "",
    };
    expect(
      serviceActionToPerformAction(performActionToServiceAction(legacy), legacy)
    ).toEqual({
      action: "perform-action",
      perform_action: "light.turn_on",
      data: { brightness: 100 },
    });
  });

  it("drops what a dashboard doesn't use", () => {
    expect(
      serviceActionToPerformAction({
        action: "light.turn_on",
        metadata: {},
        target: {},
        response_variable: "result",
      })
    ).toEqual({ action: "perform-action", perform_action: "light.turn_on" });
    expect(
      serviceActionToPerformAction({
        action: "light.turn_on",
        entity_id: "light.kitchen",
      })
    ).toEqual({
      action: "perform-action",
      perform_action: "light.turn_on",
      target: { entity_id: "light.kitchen" },
    });
  });

  it("keeps empty data, so cleared fields don't get their defaults back", () => {
    expect(
      serviceActionToPerformAction({ action: "light.turn_on", data: {} })
    ).toEqual({
      action: "perform-action",
      perform_action: "light.turn_on",
      data: {},
    });
  });

  it("reads the target from the data of older configs", () => {
    expect(
      getServiceActionTarget({
        action: "light.turn_on",
        target: { area_id: "kitchen" },
        data: {
          entity_id: "light.kitchen",
          area_id: "hall",
          floor_id: "ground",
          label_id: "evening",
          brightness: 1,
        },
      })
    ).toEqual({
      area_id: "kitchen",
      entity_id: "light.kitchen",
      floor_id: "ground",
      label_id: "evening",
    });
  });

  it("only pastes actions that perform a service", () => {
    const action = { action: "light.turn_on", metadata: {} };
    expect(getPastePerformAction({ action })).toBe(action);
    expect(getPastePerformAction(undefined)).toBeUndefined();
    expect(getPastePerformAction({ action: { delay: 5 } })).toBeUndefined();
    expect(
      getPastePerformAction({ action: { action: "{{ service }}" } })
    ).toBeUndefined();
    expect(
      getPastePerformAction({
        action: { action: "light.turn_on", target: "{{ target }}" },
      } as never)
    ).toBeUndefined();
    expect(
      getPastePerformAction({
        action: {
          action: "light.turn_on",
          data: { brightness: "{{ level }}" },
        },
      })
    ).toBeUndefined();
    expect(
      getPastePerformAction({
        action: {
          action: "light.turn_on",
          target: { entity_id: "{{ entity }}" },
        },
      })
    ).toBeUndefined();
    expect(
      getPastePerformAction({
        action: { action: "light.turn_on", entity_id: "{{ entity }}" },
      })
    ).toBeUndefined();
  });

  it("only accepts YAML that performs a service", () => {
    expect(
      isPerformActionConfig({ action: "perform-action", perform_action: "a.b" })
    ).toBe(true);
    expect(
      isPerformActionConfig({ action: "call-service", service: "a.b" })
    ).toBe(true);
    expect(isPerformActionConfig({ action: "toggle" })).toBe(false);
    expect(
      isPerformActionConfig({ action: "perform-action", perform_action: 1 })
    ).toBe(false);
    expect(isPerformActionConfig("perform-action")).toBe(false);
    expect(
      isPerformActionConfig({
        action: "perform-action",
        perform_action: "light.turn_on",
        target: { entity_id: "light.kitchen" },
        data: null,
      })
    ).toBe(true);
    expect(
      isPerformActionConfig({
        action: "perform-action",
        perform_action: "light.turn_on",
        target: "light.kitchen",
      })
    ).toBe(false);
    expect(
      isPerformActionConfig({
        action: "perform-action",
        perform_action: "light.turn_on",
        target: {
          area_id: ["kitchen"],
          exclude: { entity_id: "light.kitchen" },
        },
      })
    ).toBe(true);
    expect(
      isPerformActionConfig({
        action: "perform-action",
        perform_action: "light.turn_on",
        target: { entity_id: null },
      })
    ).toBe(false);
    expect(
      isPerformActionConfig({
        action: "perform-action",
        perform_action: "light.turn_on",
        target: { area_id: "kitchen", exclude: null },
      })
    ).toBe(false);
    expect(
      isPerformActionConfig({
        action: "perform-action",
        perform_action: "light.turn_on",
        confirmation: { text: "Sure?" },
      })
    ).toBe(true);
    expect(
      isPerformActionConfig({
        action: "perform-action",
        perform_action: "light.turn_on",
        confirmation: null,
      })
    ).toBe(false);
    expect(
      isPerformActionConfig({
        action: "perform-action",
        perform_action: "light.turn_on",
        brightness: 60,
      })
    ).toBe(false);
    expect(
      isPerformActionConfig({
        action: "call-service",
        service: "light.turn_on",
        service_data: ["brightness"],
      })
    ).toBe(false);
  });

  it("keeps the target and the data the new service supports on replace", () => {
    const services = {
      light: {
        toggle: {
          target: {},
          fields: {
            advanced_fields: { fields: { transition: { selector: {} } } },
          },
        },
      },
      script: { morning: { fields: {} } },
    } as unknown as HassServices;
    const config = {
      action: "call-service" as const,
      service: "light.turn_on",
      perform_action: "",
      service_data: {
        entity_id: "light.kitchen",
        brightness: 1,
        transition: 2,
      },
      confirmation: { text: "Sure?" },
    };
    expect(
      replacePerformAction(config, { action: "light.toggle" }, services)
    ).toEqual({
      action: "perform-action",
      perform_action: "light.toggle",
      data: { transition: 2 },
      target: { entity_id: "light.kitchen" },
      confirmation: { text: "Sure?" },
    });
    expect(
      replacePerformAction(
        config,
        { action: "light.toggle", target: { area_id: "hall" } },
        services
      ).target
    ).toEqual({ area_id: "hall" });
    expect(
      replacePerformAction(
        {
          action: "perform-action",
          perform_action: "light.toggle",
          data: { entity_id: "light.kitchen", unknown: 1 },
        },
        { action: "light.toggle", target: { area_id: "hall" } },
        services
      )
    ).toEqual({
      action: "perform-action",
      perform_action: "light.toggle",
      data: { unknown: 1 },
      target: { area_id: "hall" },
    });
    expect(
      replacePerformAction(
        { action: "perform-action", perform_action: "light.toggle", data: {} },
        { action: "light.toggle", target: { area_id: "hall" } },
        services
      ).data
    ).toEqual({});
    expect(
      replacePerformAction(config, { action: "script.morning" }, services)
    ).toEqual({
      action: "perform-action",
      perform_action: "script.morning",
      confirmation: { text: "Sure?" },
    });
  });
});
