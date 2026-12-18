import { describe, expect, it, vi } from "vitest";
import { toggleEntity } from "../../../../../src/panels/lovelace/common/entity/toggle-entity";
import type { HomeAssistant } from "../../../../../src/types";
import {
  createMockEntityState,
  createMockHass,
} from "../../../../fixtures/hass";

// Only the service names matter here.
const services = {
  cover: { toggle: {}, open_cover: {}, close_cover: {} },
  valve: { toggle: {}, open_valve: {}, close_valve: {} },
  light: { toggle: {}, turn_on: {}, turn_off: {} },
  lock: { lock: {}, unlock: {} },
  scene: { turn_on: {} },
  group: { reload: {} },
};

const mockHass = (entityId: string, state: string) =>
  ({
    ...createMockHass({
      [entityId]: createMockEntityState(entityId, state),
    }),
    services,
    callService: vi.fn(),
  }) as unknown as HomeAssistant;

describe("toggleEntity", () => {
  it.each([
    { entityId: "cover.gate", state: "opening" },
    { entityId: "valve.garden", state: "closed" },
    { entityId: "light.kitchen", state: "off" },
  ])("calls the toggle action for $entityId", async ({ entityId, state }) => {
    const hass = mockHass(entityId, state);
    await toggleEntity(hass, entityId);
    expect(hass.callService).toHaveBeenCalledExactlyOnceWith(
      entityId.split(".")[0],
      "toggle",
      { entity_id: entityId }
    );
  });

  it.each([
    { entityId: "lock.door", state: "locked", action: "lock.unlock" },
    { entityId: "lock.door", state: "unlocked", action: "lock.lock" },
    {
      entityId: "scene.movie",
      state: "2026-12-03T10:00:00+00:00",
      action: "scene.turn_on",
    },
    { entityId: "group.lights", state: "on", action: "homeassistant.turn_off" },
  ])(
    "calls $action for $entityId ($state) without a toggle action",
    async ({ entityId, state, action }) => {
      const hass = mockHass(entityId, state);
      await toggleEntity(hass, entityId);
      const [domain, service] = action.split(".");
      expect(hass.callService).toHaveBeenCalledExactlyOnceWith(
        domain,
        service,
        { entity_id: entityId }
      );
    }
  );
});
