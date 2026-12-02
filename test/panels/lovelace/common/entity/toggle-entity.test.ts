import { describe, expect, it, vi } from "vitest";
import { toggleEntity } from "../../../../../src/panels/lovelace/common/entity/toggle-entity";
import type { HomeAssistant } from "../../../../../src/types";
import {
  createMockEntityState,
  createMockHass,
} from "../../../../fixtures/hass";

const mockHass = (entityId: string, state: string) =>
  ({
    ...createMockHass({
      [entityId]: createMockEntityState(entityId, state),
    }),
    callService: vi.fn(),
  }) as unknown as HomeAssistant;

describe("toggleEntity", () => {
  it.each(["closed", "open", "opening", "closing"])(
    "lets core toggle a %s cover",
    async (state) => {
      const hass = mockHass("cover.gate", state);
      await toggleEntity(hass, "cover.gate");
      expect(hass.callService).toHaveBeenCalledExactlyOnceWith(
        "cover",
        "toggle",
        { entity_id: "cover.gate" }
      );
    }
  );

  it("turns on a light that is off", async () => {
    const hass = mockHass("light.kitchen", "off");
    await toggleEntity(hass, "light.kitchen");
    expect(hass.callService).toHaveBeenCalledExactlyOnceWith(
      "light",
      "turn_on",
      { entity_id: "light.kitchen" }
    );
  });
});
