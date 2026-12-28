import { describe, expect, it } from "vitest";
import type {
  HaFormExpandableSchema,
  HaFormSchema,
} from "../../../../../src/components/ha-form/types";
import type { AreaCardConfig } from "../../../../../src/panels/lovelace/cards/types";
import type { AreaCardFormData } from "../../../../../src/panels/lovelace/editor/config-elements/hui-area-card-editor";
import { AreaCardEditor } from "../../../../../src/panels/lovelace/editor/config-elements/hui-area-card-editor";
import type { HomeAssistant } from "../../../../../src/types";

// The conversions protect the YAML people already have. Old keys have to keep
// working, and the visual editor must keep writing what the card reads.
// Nobody would notice either breaking until a dashboard changed.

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
    expect(editor.normalizeConfig(config)).toBe(config);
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

  // The card ignores the features position in a vertical layout, and the
  // editor hides it. The saved position must survive, so that it comes back
  // when the layout goes back to horizontal.
  it("keeps the features position in a vertical layout", () => {
    expect(
      editor.configToData({
        type: "area",
        display_type: "compact",
        vertical: true,
        features_position: "inline",
      }).features_position
    ).toBe("inline");
  });

  it("drops an empty features list", () => {
    expect(
      editor.configToData({ type: "area", features: [] })
    ).not.toHaveProperty("features");
  });
});

describe("AreaCardEditor.dataToConfig", () => {
  it("writes the vertical layout in compact", () => {
    const vertical = editor.dataToConfig(
      formData({ display_type: "compact", content_layout: "vertical" })
    );
    expect(vertical.vertical).toBe(true);
    expect(vertical).not.toHaveProperty("content_layout");
  });

  // The card reads a missing vertical as false, so it is never written.
  it("does not write a horizontal layout", () => {
    expect(
      editor.dataToConfig(
        formData({ display_type: "compact", content_layout: "horizontal" })
      )
    ).not.toHaveProperty("vertical");
    expect(
      editor.dataToConfig(
        formData({ display_type: "picture", content_layout: "horizontal" })
      )
    ).not.toHaveProperty("vertical");
  });

  // The card turns vertical off outside compact, so the editor does not write
  // it there either. Choosing another type keeps the content layout in the
  // form data, but the vertical layout is forgotten at once, so coming back
  // to compact shows a horizontal layout.
  it("forgets the vertical layout when leaving compact", () => {
    const compactVertical = formData({
      display_type: "compact",
      content_layout: "vertical",
    });
    const picture = editor.dataToConfig({
      ...editor.configToData(editor.dataToConfig(compactVertical)),
      display_type: "picture",
    });
    expect(picture).not.toHaveProperty("vertical");

    const compact = editor.dataToConfig({
      ...editor.configToData(picture),
      display_type: "compact",
    });
    expect(compact).not.toHaveProperty("vertical");
    expect(editor.configToData(compact).content_layout).toBe("horizontal");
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

describe("AreaCardEditor.getSchema structure", () => {
  // Only what getSchema reads, for the alert and sensor class options.
  const hass = {
    states: {},
    entities: {},
    devices: {},
    areas: {},
    floors: {},
    localize: () => "",
    locale: { language: "en" },
  } as unknown as HomeAssistant;

  const structure = (data: Partial<AreaCardFormData>) => {
    const schema = editor.getSchema(formData(data), hass);
    if (!("tabs" in schema)) {
      throw new Error("Expected tabs");
    }
    const appearance = schema.tabs.find((tab) => tab.name === "appearance");
    const group = appearance?.schema.find(
      (item: HaFormSchema) => item.name === "structure"
    ) as HaFormExpandableSchema | undefined;
    return {
      visible: group?.visible,
      fields: group?.schema.map((field) => field.name),
    };
  };

  // ha-form shows an expandable even when all its fields are hidden. Outside
  // compact, the group only holds the features position, so it has to hide
  // with it, or an empty Structure header would show without features.
  it("shows the structure group outside compact only with features", () => {
    expect(structure({ display_type: "picture" })).toEqual({
      visible: { field: "features", operator: "exists" },
      fields: ["features_position"],
    });
  });

  it("always shows the structure group in compact", () => {
    expect(structure({ display_type: "compact" })).toEqual({
      visible: undefined,
      fields: ["content_layout", "features_position"],
    });
  });

  // The card always shows the features at the bottom in a vertical layout,
  // so the position would be a choice without effect.
  it("hides the features position in a vertical layout", () => {
    expect(
      structure({ display_type: "compact", content_layout: "vertical" }).fields
    ).toEqual(["content_layout"]);
  });
});

describe("AreaCardEditor.getSchema class options", () => {
  const binarySensor = (objectId: string, deviceClass: string) => ({
    entity_id: `binary_sensor.${objectId}`,
    state: "off",
    attributes: { device_class: deviceClass },
  });

  // Only what getSchema reads for the class options.
  const hass = {
    states: {
      "binary_sensor.living_motion": binarySensor("living_motion", "motion"),
      "binary_sensor.living_door": binarySensor("living_door", "door"),
      "binary_sensor.living_excluded": binarySensor(
        "living_excluded",
        "window"
      ),
      "binary_sensor.living_diagnostic": binarySensor(
        "living_diagnostic",
        "problem"
      ),
      "binary_sensor.kitchen_smoke": binarySensor("kitchen_smoke", "smoke"),
    },
    entities: {
      "binary_sensor.living_motion": {
        entity_id: "binary_sensor.living_motion",
        area_id: "living_room",
      },
      "binary_sensor.living_door": {
        entity_id: "binary_sensor.living_door",
        area_id: "living_room",
      },
      "binary_sensor.living_excluded": {
        entity_id: "binary_sensor.living_excluded",
        area_id: "living_room",
      },
      "binary_sensor.living_diagnostic": {
        entity_id: "binary_sensor.living_diagnostic",
        area_id: "living_room",
        entity_category: "diagnostic",
      },
      "binary_sensor.kitchen_smoke": {
        entity_id: "binary_sensor.kitchen_smoke",
        area_id: "kitchen",
      },
    },
    devices: {},
    areas: {
      living_room: { area_id: "living_room" },
      kitchen: { area_id: "kitchen" },
    },
    floors: {},
    localize: () => "",
    locale: { language: "en" },
  } as unknown as HomeAssistant;

  const classOptions = (
    data: Partial<AreaCardFormData>,
    name: "alert_classes" | "sensor_classes",
    testHass: HomeAssistant = hass
  ) => {
    const schema = editor.getSchema(formData(data), testHass);
    if (!("tabs" in schema)) {
      throw new Error("Expected tabs");
    }
    const essentials = schema.tabs.find((tab) => tab.name === "essentials");
    const field = essentials?.schema.find((item) => item.name === name);
    return field && "selector" in field && "select" in field.selector
      ? field.selector.select?.options.map((option) =>
          typeof option === "string" ? option : option.value
        )
      : undefined;
  };

  // The options offer the classes of the area's own entities, besides the
  // classes already picked. Other areas, excluded entities and diagnostic
  // entities must not add theirs.
  it("offers the classes of the area's entities", () => {
    expect(
      classOptions(
        {
          alert_classes: ["moisture"],
          exclude_entities: ["binary_sensor.living_excluded"],
        },
        "alert_classes"
      )?.sort()
    ).toEqual(["door", "moisture", "motion"]);
  });

  // The states and registries are null at startup, and the editor can open
  // before they arrive, one at a time. Reading them then used to throw, and
  // the editor fell back to YAML.
  it.each(["states", "entities", "devices", "areas", "floors"])(
    "builds the schema while hass.%s is still null",
    (key) => {
      const loadingHass = { ...hass, [key]: null } as HomeAssistant;
      expect(
        classOptions({ alert_classes: ["door"] }, "alert_classes", loadingHass)
      ).toEqual(["door"]);
      expect(
        classOptions(
          { sensor_classes: ["power"] },
          "sensor_classes",
          loadingHass
        )
      ).toEqual(["power"]);
    }
  );

  it("builds the schema while all the registries are still loading", () => {
    const loadingHass = {
      ...hass,
      entities: null,
      devices: null,
      areas: null,
      floors: null,
    } as unknown as HomeAssistant;
    expect(
      classOptions({ alert_classes: ["door"] }, "alert_classes", loadingHass)
    ).toEqual(["door"]);
  });
});
