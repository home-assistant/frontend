import type { Connection } from "home-assistant-js-websocket";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkForEntityUpdates,
  countInstallableUpdates,
  filterUpdateEntitiesParameterized,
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

describe("read-only Core updates", () => {
  it("includes Container Core in update notifications without treating other read-only updates as installable", () => {
    const states = {
      "update.core": createMockEntityState("update.core", "on", {
        title: "Home Assistant Core",
        supported_features: 0,
      }),
      "update.firmware": createMockEntityState("update.firmware", "on", {
        title: "Device Firmware",
        supported_features: 0,
      }),
      "update.installable": createMockEntityState("update.installable", "on", {
        title: "Installable",
        supported_features: UpdateEntityFeature.INSTALL,
      }),
    };
    const formatEntityName = createMockHass(states).formatEntityName;

    expect(countInstallableUpdates(states)).toBe(2);
    expect(
      filterUpdateEntitiesParameterized(states, formatEntityName).map(
        (entity) => entity.entity_id
      )
    ).toEqual(["update.core", "update.installable"]);
    expect(
      filterUpdateEntitiesParameterized(
        states,
        formatEntityName,
        false,
        true
      ).map((entity) => entity.entity_id)
    ).toEqual(["update.firmware"]);
  });

  it("includes skipped Core updates only when skipped updates are requested", () => {
    const states = {
      "update.core": createMockEntityState("update.core", "off", {
        title: "Home Assistant Core",
        supported_features: 0,
        skipped_version: "2027.1.0",
      }),
    };
    const formatEntityName = createMockHass(states).formatEntityName;

    expect(countInstallableUpdates(states)).toBe(0);
    expect(filterUpdateEntitiesParameterized(states, formatEntityName)).toEqual(
      []
    );
    expect(
      filterUpdateEntitiesParameterized(states, formatEntityName, true).map(
        (entity) => entity.entity_id
      )
    ).toEqual(["update.core"]);
  });
});
