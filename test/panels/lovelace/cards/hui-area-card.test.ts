import { describe, expect, it, vi } from "vitest";
import { HuiAreaCard } from "../../../../src/panels/lovelace/cards/hui-area-card";
import type { AreaCardConfig } from "../../../../src/panels/lovelace/cards/types";
import { AreaCardEditor } from "../../../../src/panels/lovelace/editor/config-elements/hui-area-card-editor";
import type { LovelaceCard } from "../../../../src/panels/lovelace/types";
import type { HomeAssistant } from "../../../../src/types";

// The picture of an area card has its own tap action, which defaults to more
// info on the area's camera. These tests pin down which action a tap sends
// when the area has no camera.

// Bundler-defined globals the card's import graph reads at eval time.
vi.hoisted(() => {
  Object.assign(globalThis, {
    __STATIC_PATH__: "/",
    __HASS_URL__: "",
    __BUILD__: "modern",
    __VERSION__: "test",
    __BACKWARDS_COMPAT__: false,
    __SUPERVISOR__: false,
    __NAMESPACE__: "frontend",
  });
});

interface AreaCardInternals {
  _registries: unknown;
  _areaStates: Record<string, unknown>;
  // eslint-disable-next-line @typescript-eslint/naming-convention -- private card internals
  _handleImageAction: (ev: { detail: { action: string } }) => void;
}

const tapImage = (
  config: Partial<AreaCardConfig>,
  cameraEntityId?: string
): unknown => {
  const card = document.createElement(
    "hui-area-card"
  ) as unknown as LovelaceCard & AreaCardInternals;
  card.setConfig({ type: "area", area: "living_room", ...config });
  card._registries = {
    entities: cameraEntityId
      ? {
          [cameraEntityId]: {
            entity_id: cameraEntityId,
            area_id: "living_room",
          },
        }
      : {},
    devices: {},
  };
  card._areaStates = cameraEntityId ? { [cameraEntityId]: {} } : {};
  let actionConfig: unknown;
  card.addEventListener("hass-action", (ev) => {
    actionConfig = (ev as CustomEvent).detail.config;
  });
  card._handleImageAction({ detail: { action: "tap" } });
  return actionConfig;
};

describe("hui-area-card image tap", () => {
  const cameraCard = {
    display_type: "camera",
    navigation_path: "/home/living_room",
  } as const;

  it("opens the camera of the area", () => {
    expect(tapImage(cameraCard, "camera.living_room")).toEqual({
      entity: "camera.living_room",
      tap_action: { action: "more-info" },
    });
  });

  it("falls back to the card action when the area has no camera", () => {
    expect(tapImage(cameraCard)).toMatchObject({
      tap_action: { action: "navigate", navigation_path: "/home/living_room" },
    });
  });

  it("keeps an image action that needs no camera", () => {
    expect(
      tapImage({
        ...cameraCard,
        image_tap_action: { action: "navigate", navigation_path: "/lights" },
      })
    ).toEqual({
      entity: undefined,
      tap_action: { action: "navigate", navigation_path: "/lights" },
    });
  });
});

// The editor form fills in default classes, but the card shows none when they
// are missing. A new card has to carry the defaults, or its preview differs
// from the form until the first edit.
describe("hui-area-card stub config", () => {
  it("carries the default classes the editor form shows", async () => {
    const stub = await HuiAreaCard.getStubConfig({
      areas: { living_room: { area_id: "living_room" } },
    } as unknown as HomeAssistant);
    const { alert_classes, sensor_classes } = new AreaCardEditor().configToData(
      { type: "area", area: "living_room" }
    );
    expect(stub).toEqual({
      type: "area",
      area: "living_room",
      alert_classes,
      sensor_classes,
    });
  });
});
