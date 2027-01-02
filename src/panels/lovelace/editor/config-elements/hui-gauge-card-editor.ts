import {
  array,
  assert,
  assign,
  boolean,
  number,
  object,
  optional,
  string,
} from "superstruct";
import { NON_NUMERIC_ATTRIBUTES } from "../../../../data/entity/entity_attributes";
import { resolveColorInTheme } from "../../../../common/color/resolve-color-in-theme";
import type { HomeAssistant } from "../../../../types";
import {
  DEFAULT_MAX,
  DEFAULT_MIN,
  severityMap,
} from "../../cards/hui-gauge-card";
import type { GaugeCardConfig, GaugeSegment } from "../../cards/types";
import {
  type UiAction,
  supportedActions,
} from "../../components/hui-action-editor";
import type {
  LovelaceConfigEditor,
  LovelaceConfigEditorActions,
  LovelaceConfigEditorSchema,
} from "../../types";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { entityNameStruct } from "../structs/entity-name-struct";

// The gauge card has no toggle action.
const TAP_ACTIONS: UiAction[] = [
  "more-info",
  "navigate",
  "url",
  "perform-action",
  "assist",
  "none",
];

type GaugeColorMode = "color" | "severity" | "segments";

export interface GaugeCardFormData extends GaugeCardConfig {
  color_mode: GaugeColorMode;
}

const gaugeSegmentStruct = object({
  from: number(),
  color: string(),
  label: optional(string()),
});

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    entity: optional(string()),
    name: optional(entityNameStruct),
    attribute: optional(string()),
    unit: optional(string()),
    min: optional(number()),
    max: optional(number()),
    severity: optional(object()),
    color: optional(string()),
    theme: optional(string()),
    needle: optional(boolean()),
    segments: optional(array(gaugeSegmentStruct)),
    tap_action: optional(supportedActions(actionConfigStruct, TAP_ACTIONS)),
    hold_action: optional(supportedActions(actionConfigStruct, TAP_ACTIONS)),
    double_tap_action: optional(
      supportedActions(actionConfigStruct, TAP_ACTIONS)
    ),
  })
);

const sortSegments = (segments: GaugeSegment[]): GaugeSegment[] =>
  [...segments].sort((a, b) => a.from - b.from);

// Segments win over severity, as on the card.
const colorMode = (config: GaugeCardConfig): GaugeColorMode => {
  if (config.segments) {
    return "segments";
  }
  if (config.severity) {
    return "severity";
  }
  return "color";
};

export class GaugeCardEditor implements LovelaceConfigEditor<
  GaugeCardConfig,
  GaugeCardFormData
> {
  public configKeyOrder = Object.keys(cardConfigStruct.schema);

  // The swatches follow the card's theme.
  public schemaDependencies = ["theme"];

  public assertConfig(config: GaugeCardConfig): void {
    assert(config, cardConfigStruct);
  }

  public configToData(config: GaugeCardConfig): GaugeCardFormData {
    const data: GaugeCardFormData = {
      ...config,
      color_mode: colorMode(config),
    };

    if (data.segments) {
      data.segments = sortSegments(data.segments);
    }

    return data;
  }

  public dataToConfig(data: GaugeCardFormData): GaugeCardConfig {
    const { color_mode, ...config } = data;

    // The card shows no needle without the key, so the editor only writes
    // needle: true, like vertical on the tile card.
    if (!config.needle) {
      delete config.needle;
    }

    // The severity grid writes its values in severity. The card reads all
    // three levels.
    if (color_mode === "severity") {
      config.severity = {
        green: config.severity?.green || 0,
        yellow: config.severity?.yellow || 0,
        red: config.severity?.red || 0,
      };
    } else {
      delete config.severity;
    }

    if (color_mode === "segments") {
      config.segments = sortSegments(config.segments ?? []);
    } else {
      delete config.segments;
    }

    if (color_mode !== "color") {
      delete config.color;
    }

    return config;
  }

  public getSchema(
    data: GaugeCardFormData,
    hass: HomeAssistant
  ): LovelaceConfigEditorSchema {
    // The card applies its own theme, which the editor does not have.
    const themeColor = (color: string) =>
      resolveColorInTheme(hass.themes, data.theme, color);

    return {
      tabs: [
        {
          name: "essentials",
          schema: [
            {
              name: "entity",
              selector: {
                entity: {
                  domain: ["counter", "input_number", "number", "sensor"],
                },
              },
            },
            {
              name: "attribute",
              selector: {
                attribute: {
                  hide_attributes: NON_NUMERIC_ATTRIBUTES,
                },
              },
              context: { filter_entity: "entity" },
            },
            {
              name: "name",
              selector: {
                entity_name: {},
              },
              context: { entity: "entity" },
            },
            { name: "unit", selector: { text: {} } },
            {
              name: "",
              type: "grid",
              schema: [
                {
                  name: "min",
                  default: DEFAULT_MIN,
                  selector: { number: { mode: "box", step: "any" } },
                },
                {
                  name: "max",
                  default: DEFAULT_MAX,
                  selector: { number: { mode: "box", step: "any" } },
                },
              ],
            },
          ],
        },
        {
          name: "appearance",
          schema: [
            {
              name: "display",
              type: "expandable",
              expanded: true,
              flatten: true,
              schema: [{ name: "needle", selector: { boolean: {} } }],
            },
            {
              name: "colors",
              type: "expandable",
              expanded: true,
              flatten: true,
              schema: [
                {
                  name: "color_mode",
                  required: true,
                  selector: {
                    select: {
                      mode: "dropdown",
                      translation_key: "color_mode",
                      options: ["color", "severity", "segments"],
                    },
                  },
                },
                {
                  name: "color",
                  visible: { field: "color_mode", value: "color" },
                  selector: {
                    ui_color: {
                      default_color: "default",
                      translation_key: "color",
                      extra_options: [
                        {
                          value: "default",
                          display_color: themeColor(severityMap.normal),
                        },
                      ],
                    },
                  },
                },
                {
                  name: "segments",
                  visible: { field: "color_mode", value: "segments" },
                  selector: {
                    object: {
                      multiple: true,
                      reorder: false,
                      translation_key: "segments",
                      color_field: "color",
                      fields: {
                        from: {
                          required: true,
                          selector: { number: { mode: "box", step: "any" } },
                        },
                        color: {
                          required: true,
                          selector: { ui_color: {} },
                        },
                        label: {
                          selector: { text: {} },
                        },
                      },
                    },
                  },
                },
                {
                  // Without flatten, the grid reads and writes its values in
                  // severity.
                  name: "severity",
                  type: "grid",
                  visible: { field: "color_mode", value: "severity" },
                  schema: [
                    {
                      name: "green",
                      selector: {
                        number: {
                          mode: "box",
                          step: "any",
                          color_swatch: themeColor(severityMap.green),
                        },
                      },
                    },
                    {
                      name: "yellow",
                      selector: {
                        number: {
                          mode: "box",
                          step: "any",
                          color_swatch: themeColor(severityMap.yellow),
                        },
                      },
                    },
                    {
                      name: "red",
                      selector: {
                        number: {
                          mode: "box",
                          step: "any",
                          color_swatch: themeColor(severityMap.red),
                        },
                      },
                    },
                  ],
                },
              ],
            },
            {
              name: "more",
              type: "expandable",
              expanded: true,
              flatten: true,
              schema: [{ name: "theme", selector: { theme: {} } }],
            },
          ],
        },
      ],
    };
  }

  public getActions(): LovelaceConfigEditorActions {
    return {
      tap_action: { default: "more-info", actions: TAP_ACTIONS },
      hold_action: { optional: true, actions: TAP_ACTIONS },
      double_tap_action: { optional: true, actions: TAP_ACTIONS },
    };
  }
}
