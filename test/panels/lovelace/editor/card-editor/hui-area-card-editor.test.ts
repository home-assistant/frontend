import { describe, expect, it } from "vitest";
import type { AreaCardConfig } from "../../../../../src/panels/lovelace/cards/types";
import type { AreaCardFormData } from "../../../../../src/panels/lovelace/editor/config-elements/hui-area-card-editor";
import { AreaCardEditor } from "../../../../../src/panels/lovelace/editor/config-elements/hui-area-card-editor";

// These protect the YAML people already have. Old keys have to keep working,
// and opening a card in the visual editor must not write keys the card
// ignores. Nobody would notice either breaking until a dashboard changed.

const editor = new AreaCardEditor();

const formData = (data: Partial<AreaCardFormData>): AreaCardFormData => ({
  type: "area",
  area: "living_room",
  content_layout: "horizontal",
  ...data,
});

describe("AreaCardEditor.normalizeConfig", () => {
  it("turns navigation_path into a navigate tap action", () => {
    expect(
      editor.normalizeConfig({
        type: "area",
        area: "living_room",
        navigation_path: "/lovelace/living",
      })
    ).toEqual({
      type: "area",
      area: "living_room",
      tap_action: { action: "navigate", navigation_path: "/lovelace/living" },
    });
  });

  it("drops navigation_path when there is a tap action", () => {
    expect(
      editor.normalizeConfig({
        type: "area",
        navigation_path: "/lovelace/living",
        tap_action: { action: "none" },
      })
    ).toEqual({ type: "area", tap_action: { action: "none" } });
  });

  it("turns show_camera into a display type", () => {
    expect(editor.normalizeConfig({ type: "area", show_camera: true })).toEqual(
      { type: "area", display_type: "camera" }
    );
    expect(
      editor.normalizeConfig({ type: "area", show_camera: false })
    ).toEqual({ type: "area", display_type: "picture" });
  });

  it("keeps the display type over show_camera", () => {
    expect(
      editor.normalizeConfig({
        type: "area",
        show_camera: true,
        display_type: "icon",
      })
    ).toEqual({ type: "area", display_type: "icon" });
  });

  it("leaves a current config as it is", () => {
    const config: AreaCardConfig = {
      type: "area",
      area: "living_room",
      display_type: "compact",
      vertical: true,
    };
    expect(editor.normalizeConfig(config)).toEqual(config);
  });
});

describe("AreaCardEditor.configToData", () => {
  it("fills in the defaults the form shows", () => {
    expect(editor.configToData({ type: "area", area: "living_room" })).toEqual({
      type: "area",
      area: "living_room",
      camera_view: "auto",
      alert_classes: ["motion", "moisture"],
      sensor_classes: ["temperature", "humidity"],
      display_type: "picture",
      content_layout: "horizontal",
      features_position: "bottom",
    });
  });

  it("reads vertical as the content layout in compact", () => {
    const data = editor.configToData({
      type: "area",
      display_type: "compact",
      vertical: true,
    });
    expect(data.content_layout).toBe("vertical");
    expect(data).not.toHaveProperty("vertical");
  });

  // The card ignores vertical outside the compact type.
  it("ignores vertical outside compact", () => {
    const data = editor.configToData({
      type: "area",
      display_type: "picture",
      vertical: true,
    });
    expect(data.content_layout).toBe("horizontal");
  });

  it("drops an empty features list", () => {
    expect(
      editor.configToData({ type: "area", features: [] })
    ).not.toHaveProperty("features");
  });
});

describe("AreaCardEditor.dataToConfig", () => {
  it("writes vertical only for a vertical compact card", () => {
    expect(
      editor.dataToConfig(
        formData({ display_type: "compact", content_layout: "vertical" })
      ).vertical
    ).toBe(true);
    expect(
      editor.dataToConfig(
        formData({ display_type: "picture", content_layout: "vertical" })
      )
    ).not.toHaveProperty("vertical");
  });

  it("does not write vertical: false", () => {
    const config = editor.dataToConfig(
      formData({ display_type: "compact", content_layout: "horizontal" })
    );
    expect(config).not.toHaveProperty("vertical");
    expect(config).not.toHaveProperty("content_layout");
  });

  it("drops the camera view outside the camera type", () => {
    expect(
      editor.dataToConfig(
        formData({ display_type: "icon", camera_view: "live" })
      )
    ).not.toHaveProperty("camera_view");
    expect(
      editor.dataToConfig(
        formData({ display_type: "camera", camera_view: "live" })
      ).camera_view
    ).toBe("live");
  });

  it("drops the image tap action in compact", () => {
    expect(
      editor.dataToConfig(
        formData({
          display_type: "compact",
          image_tap_action: { action: "navigate", navigation_path: "/a" },
        })
      )
    ).not.toHaveProperty("image_tap_action");
  });

  // Only the camera type has an entity to show more info for.
  it("drops a more-info image tap action outside the camera type", () => {
    expect(
      editor.dataToConfig(
        formData({
          display_type: "picture",
          image_tap_action: { action: "more-info" },
        })
      )
    ).not.toHaveProperty("image_tap_action");
    expect(
      editor.dataToConfig(
        formData({
          display_type: "camera",
          image_tap_action: { action: "more-info" },
        })
      ).image_tap_action
    ).toEqual({ action: "more-info" });
  });

  it("keeps another image tap action outside the camera type", () => {
    expect(
      editor.dataToConfig(
        formData({
          display_type: "picture",
          image_tap_action: { action: "navigate", navigation_path: "/a" },
        })
      ).image_tap_action
    ).toEqual({ action: "navigate", navigation_path: "/a" });
  });

  it("drops an empty features list", () => {
    expect(editor.dataToConfig(formData({ features: [] }))).not.toHaveProperty(
      "features"
    );
  });
});
