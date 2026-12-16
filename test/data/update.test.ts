import type { Connection } from "home-assistant-js-websocket";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkForEntityUpdates,
  countInstallableUpdates,
  UpdateEntityFeature,
} from "../../src/data/update";
import { showAlertDialog } from "../../src/dialogs/generic/show-dialog-box";
import type { HomeAssistant } from "../../src/types";
import { createMockEntityState } from "../fixtures/hass";

vi.mock("../../src/dialogs/generic/show-dialog-box", () => ({
  showAlertDialog: vi.fn(),
}));

describe("checkForEntityUpdates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    {
      scenario: "all update entities are restored",
      states: [
        createMockEntityState("update.unavailable", "unavailable", {
          restored: true,
        }),
      ],
      messageKey: "update_integrations_not_loaded",
    },
    {
      scenario: "no update entities exist",
      states: [createMockEntityState("sensor.version", "1.0")],
      messageKey: "no_update_entities",
    },
  ])(
    "shows the correct message when $scenario",
    async ({ states, messageKey }) => {
      const callService = vi.fn();
      const connection = { subscribeEvents: vi.fn() };

      const element = document.createElement("div");
      await checkForEntityUpdates(
        element,
        Object.fromEntries(states.map((entity) => [entity.entity_id, entity])),
        (key) => key,
        connection as unknown as Connection,
        callService
      );

      expect(showAlertDialog).toHaveBeenCalledExactlyOnceWith(element, {
        title: `ui.panel.config.updates.${messageKey}.title`,
        text: `ui.panel.config.updates.${messageKey}.description`,
        warning: true,
      });
      expect(callService).not.toHaveBeenCalled();
      expect(connection.subscribeEvents).not.toHaveBeenCalled();
    }
  );
});

describe("countInstallableUpdates", () => {
  it("counts installable update entities and skips hidden ones when registry is provided", () => {
    const states = {
      "update.installable": createMockEntityState("update.installable", "on", {
        supported_features: UpdateEntityFeature.INSTALL,
      }),
      "update.hidden": createMockEntityState("update.hidden", "on", {
        supported_features: UpdateEntityFeature.INSTALL,
      }),
      "update.up_to_date": createMockEntityState("update.up_to_date", "off", {
        supported_features: UpdateEntityFeature.INSTALL,
      }),
      "sensor.other": createMockEntityState("sensor.other", "on"),
    };
    const entities = {
      "update.hidden": { entity_id: "update.hidden", hidden: true, labels: [] },
    } as unknown as HomeAssistant["entities"];

    expect(countInstallableUpdates(states)).toBe(2);
    expect(countInstallableUpdates(states, entities)).toBe(1);
  });
});
