import { describe, expect, it } from "vitest";
import type { Action } from "../../src/data/script";
import { getActionType } from "../../src/data/script";
import { describeAction } from "../../src/data/script_i18n";
import type { AutomationTraceExtended } from "../../src/data/trace";
import { buildTraceLabels } from "../../src/data/trace-labels";
import type { HomeAssistant, HomeAssistantFormatters } from "../../src/types";

const DESCRIPTION_KEY =
  "ui.panel.config.automation.editor.actions.type.service.description";

const TRANSLATIONS: Record<string, string> = {
  "component.light.title": "Light",
  "component.light.services.turn_on.name": "Turn on",
  "component.scene.title": "Scene",
  "component.scene.services.turn_on.name": "Activate",
};

/** Echoes the key for UI strings, so assertions skip English copy. */
const hass = {
  localize: (key: string, params?: Record<string, unknown>) => {
    if (key.startsWith("component.")) {
      return TRANSLATIONS[key] ?? "";
    }
    return params ? `${key}(${Object.values(params).join("|")})` : key;
  },
  locale: { language: "en" },
  states: {},
  services: { light: { turn_on: {} }, scene: { turn_on: {} } },
  entities: {},
  config: {},
} as unknown as HomeAssistant;

const formatters = {} as HomeAssistantFormatters;

// A trace holds the config as it was written, so a service call can use
// either the `action` key or the legacy `service` key.
describe.each(["action", "service"])(
  "describing a service call written with `%s`",
  (key) => {
    const serviceCall = (service: string) => ({ [key]: service }) as Action;

    it("names a known action", () => {
      expect(
        describeAction(
          serviceCall("light.turn_on"),
          [],
          hass.localize,
          hass.locale,
          hass.config,
          hass.states,
          hass.entities,
          hass.services,
          formatters
        )
      ).toBe("Light: Turn on");
    });

    it("falls back to the ID of an unknown action", () => {
      expect(
        describeAction(
          serviceCall("light.unknown"),
          [],
          hass.localize,
          hass.locale,
          hass.config,
          hass.states,
          hass.entities,
          hass.services,
          formatters
        )
      ).toBe("light.unknown");
    });

    it("says a templated action is templated", () => {
      expect(
        describeAction(
          serviceCall("light.turn_{{ 'on' }}"),
          [],
          hass.localize,
          hass.locale,
          hass.config,
          hass.states,
          hass.entities,
          hass.services,
          formatters
        )
      ).toBe(`${DESCRIPTION_KEY}.service_based_on_template_no_targets()`);
    });

    it("labels the step of a trace", () => {
      const timestamp = "2026-09-17T00:00:00Z";
      const trace = {
        domain: "automation",
        item_id: "test",
        run_id: "test",
        state: "stopped",
        script_execution: "finished",
        last_step: null,
        timestamp: { start: timestamp, finish: timestamp },
        context: { id: "test", user_id: null },
        trigger: "manual",
        config: {
          alias: "Test",
          triggers: [],
          conditions: [],
          actions: [serviceCall("light.turn_on")],
        },
        trace: { "action/0": [{ path: "action/0", timestamp }] },
      } as unknown as AutomationTraceExtended;

      expect(
        buildTraceLabels(
          trace,
          undefined,
          hass.localize,
          hass.locale,
          hass.config,
          hass.states,
          hass.entities,
          hass.services,
          formatters
        )["action/0"]
      ).toContain("Light: Turn on");
    });
  }
);

// The editor migrates the legacy `scene` shorthand to the scene.turn_on
// action, but a trace keeps it as written.
describe("describing the legacy scene shorthand", () => {
  const sceneAction = { scene: "scene.romantic" } as unknown as Action;

  it("names the scene.turn_on action", () => {
    expect(
      describeAction(
        sceneAction,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        hass.services,
        formatters
      )
    ).toBe("Scene: Activate");
  });

  it("names the scene.turn_on action when given the type the trace timeline detects", () => {
    expect(
      describeAction(
        sceneAction,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        hass.services,
        formatters,
        getActionType(sceneAction)
      )
    ).toBe("Scene: Activate");
  });
});
