import { describe, expect, it } from "vitest";
import { supportsAreaControlsCardFeature } from "../../../../src/panels/lovelace/card-features/hui-area-controls-card-feature";
import type { HomeAssistant } from "../../../../src/types";

describe("supportsAreaControlsCardFeature", () => {
  it("supports a context with a known area", () => {
    const hass = {
      areas: { living_room: { area_id: "living_room" } },
    } as unknown as HomeAssistant;
    expect(
      supportsAreaControlsCardFeature(hass, { area_id: "living_room" })
    ).toBe(true);
  });

  // The areas are null at startup, and the area card editor can open before
  // they arrive. Reading them then threw, and the features control didn't show.
  it("does not support an area before the areas arrive", () => {
    const hass = { areas: null } as unknown as HomeAssistant;
    expect(
      supportsAreaControlsCardFeature(hass, { area_id: "living_room" })
    ).toBe(false);
  });
});
