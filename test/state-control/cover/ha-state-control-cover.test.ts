import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it } from "vitest";
import {
  formattersContext,
  internationalizationContext,
} from "../../../src/data/context";
import type { CoverEntity } from "../../../src/data/cover";
import { CoverEntityFeature } from "../../../src/data/cover";
import "../../../src/state-control/cover/ha-state-control-cover";
import type { HaStateControlCover } from "../../../src/state-control/cover/ha-state-control-cover";
import { createMockHass } from "../../fixtures/hass";

const mount = async (
  attributes: CoverEntity["attributes"],
  dir: "ltr" | "rtl"
): Promise<HaStateControlCover> => {
  document.dir = dir;
  const hass = createMockHass();
  const host = document.createElement("div");
  new ContextProvider(host, {
    context: internationalizationContext,
    initialValue: hass,
  });
  new ContextProvider(host, {
    context: formattersContext,
    initialValue: hass,
  });
  const el = document.createElement("ha-state-control-cover");
  el.stateObj = {
    entity_id: "cover.test",
    state: "open",
    attributes: {
      current_position: 40,
      supported_features: CoverEntityFeature.SET_POSITION,
      ...attributes,
    },
  } as CoverEntity;
  host.append(el);
  document.body.append(host);
  await el.updateComplete;
  return el;
};

const isMirrored = (el: HaStateControlCover) =>
  el.shadowRoot!.querySelector('g[transform*="scale(-1 1)"]') !== null;

const valueAfterKey = async (el: HaStateControlCover, key: string) => {
  const slider = el.shadowRoot!.querySelector('[role="slider"]')!;
  slider.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  await el.updateComplete;
  return Number(slider.getAttribute("aria-valuenow"));
};

afterEach(() => {
  document.body.replaceChildren();
  document.dir = "ltr";
});

describe("ha-state-control-cover opening direction", () => {
  describe.each(["gate", "curtain"])("%s", (device_class) => {
    it.each([
      { opening_direction: undefined, dir: "ltr", mirrored: false },
      { opening_direction: undefined, dir: "rtl", mirrored: true },
      { opening_direction: "up", dir: "ltr", mirrored: false },
      { opening_direction: "up", dir: "rtl", mirrored: true },
      { opening_direction: "left", dir: "ltr", mirrored: false },
      { opening_direction: "left", dir: "rtl", mirrored: false },
      { opening_direction: "right", dir: "ltr", mirrored: true },
      { opening_direction: "right", dir: "rtl", mirrored: true },
    ] as const)(
      "opens to the right: $mirrored with $opening_direction in $dir",
      async ({ opening_direction, dir, mirrored }) => {
        const el = await mount({ device_class, opening_direction }, dir);

        expect(isMirrored(el)).toBe(mirrored);
        // The handle moves the way the arrow points
        expect(await valueAfterKey(el, "ArrowRight")).toBe(mirrored ? 41 : 39);
        expect(await valueAfterKey(el, "ArrowLeft")).toBe(40);
      }
    );
  });

  it.each([
    { dir: "ltr", value: 41 },
    { dir: "rtl", value: 39 },
  ] as const)(
    "ignores a side on a cover that is drawn vertically in $dir",
    async ({ dir, value }) => {
      const el = await mount(
        { device_class: "shade", opening_direction: "right" },
        dir
      );

      expect(isMirrored(el)).toBe(false);
      expect(await valueAfterKey(el, "ArrowRight")).toBe(value);
    }
  );
});
