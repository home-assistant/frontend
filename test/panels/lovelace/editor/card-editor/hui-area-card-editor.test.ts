import { describe, expect, it } from "vitest";
import type {
  HaFormExpandableSchema,
  HaFormSchema,
} from "../../../../../src/components/ha-form/types";
import type { AreaCardConfig } from "../../../../../src/panels/lovelace/cards/types";
import type { AreaCardFormData } from "../../../../../src/panels/lovelace/editor/config-elements/hui-area-card-editor";
import { AreaCardEditor } from "../../../../../src/panels/lovelace/editor/config-elements/hui-area-card-editor";
import type { HomeAssistant } from "../../../../../src/types";

// These protect the YAML people already have. Old keys have to keep working,
// and a change made in the visual editor must not write keys the card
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

describe("AreaCardEditor.getActions", () => {
  const AREA_ACTIONS = ["navigate", "url", "perform-action", "none"];

  // The card has no entity, so its tap action can't show more info.
  it("limits the tap action to the actions an area can do", () => {
    expect(
      editor.getActions(formData({ display_type: "picture" })).tap_action
    ).toEqual({ default: "none", actions: AREA_ACTIONS });
  });

  it("has no image tap action in compact", () => {
    expect(
      editor.getActions(formData({ display_type: "compact" }))
    ).not.toHaveProperty("image_tap_action");
  });

  it("offers more info on the image only for the camera type", () => {
    expect(
      editor.getActions(formData({ display_type: "camera" })).image_tap_action
    ).toEqual({
      default: "more-info",
      actions: ["more-info", ...AREA_ACTIONS],
    });
    expect(
      editor.getActions(formData({ display_type: "picture" })).image_tap_action
    ).toEqual({ default: "none", actions: AREA_ACTIONS });
  });
});

describe("AreaCardEditor.getSchema", () => {
  // Only what getSchema reads, for the alert and sensor class options.
  const hass = {
    states: {},
    entities: {},
    devices: {},
    floors: {},
    areas: {},
    localize: () => "",
    locale: { language: "en" },
  } as unknown as HomeAssistant;

  const appearance = (data: Partial<AreaCardFormData>) => {
    const schema = editor.getSchema(formData(data), hass);
    if (!("tabs" in schema)) {
      throw new Error("Expected tabs");
    }
    const tab = schema.tabs.find((item) => item.name === "appearance");
    return tab!.schema as readonly HaFormSchema[];
  };

  const group = (schema: readonly HaFormSchema[], name: string) =>
    schema.find((item) => item.name === name) as
      HaFormExpandableSchema | undefined;

  const fieldNames = (item: HaFormExpandableSchema | undefined) =>
    item?.schema.map((field) => field.name);

  it("shows the structure group outside compact only with features", () => {
    const structure = group(
      appearance({ display_type: "picture" }),
      "structure"
    );
    expect(structure?.visible).toEqual({
      field: "features",
      operator: "exists",
    });
    expect(fieldNames(structure)).toEqual(["features_position"]);
  });

  it("shows the content layout only in compact", () => {
    const structure = group(
      appearance({ display_type: "compact" }),
      "structure"
    );
    expect(structure?.visible).toBeUndefined();
    expect(fieldNames(structure)).toEqual([
      "content_layout",
      "features_position",
    ]);
  });

  // Features always sit below the content in a vertical layout.
  it("hides the features position in a vertical compact layout", () => {
    expect(
      fieldNames(
        group(
          appearance({ display_type: "compact", content_layout: "vertical" }),
          "structure"
        )
      )
    ).toEqual(["content_layout"]);
  });

  it("shows the camera view only for the camera type", () => {
    const cameraView = group(
      appearance({ display_type: "picture" }),
      "display"
    )?.schema.find((field) => field.name === "camera_view");
    expect(cameraView?.visible).toEqual({
      field: "display_type",
      value: "camera",
    });
  });

  // The registries are null at startup, and the editor can open before they
  // arrive. Reading them then used to throw, and the editor fell back to YAML.
  it("builds the schema before the registries arrive", () => {
    const loadingHass = {
      ...hass,
      entities: null,
      devices: null,
      areas: null,
      floors: null,
    } as unknown as HomeAssistant;
    const schema = editor.getSchema(
      formData({ alert_classes: ["door"], sensor_classes: ["power"] }),
      loadingHass
    );
    if (!("tabs" in schema)) {
      throw new Error("Expected tabs");
    }
    const essentials = schema.tabs.find((tab) => tab.name === "essentials");
    const optionValues = (name: string) => {
      const field = essentials?.schema.find((item) => item.name === name);
      return field && "selector" in field && "select" in field.selector
        ? field.selector.select?.options.map((option) =>
            typeof option === "string" ? option : option.value
          )
        : undefined;
    };
    expect(optionValues("alert_classes")).toEqual(["door"]);
    expect(optionValues("sensor_classes")).toEqual(["power"]);
  });
});
