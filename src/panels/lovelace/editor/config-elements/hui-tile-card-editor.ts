import {
  any,
  array,
  assert,
  assign,
  boolean,
  enums,
  object,
  optional,
  string,
  union,
} from "superstruct";
import {
  stateContentHasDate,
  stateContentHasTimestamp,
} from "../../../../state-display/state-display";
import type { HomeAssistant } from "../../../../types";
import { getEntityDefaultTileIconAction } from "../../cards/tile/tile-card-helpers";
import type { TileCardConfig } from "../../cards/types";
import { timeFormatConfigStruct } from "../../components/types";
import type {
  LovelaceConfigEditor,
  LovelaceConfigEditorActions,
  LovelaceConfigEditorSchema,
} from "../../types";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceCardConfig } from "../structs/base-card-struct";
import { entityNameStruct } from "../structs/entity-name-struct";
import { colorSchema } from "./content-schema";

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    entity: optional(string()),
    name: optional(entityNameStruct),
    icon: optional(string()),
    color: optional(string()),
    show_entity_picture: optional(boolean()),
    hide_state: optional(boolean()),
    state_content: optional(union([string(), array(string())])),
    vertical: optional(boolean()),
    tap_action: optional(actionConfigStruct),
    hold_action: optional(actionConfigStruct),
    double_tap_action: optional(actionConfigStruct),
    icon_tap_action: optional(actionConfigStruct),
    icon_hold_action: optional(actionConfigStruct),
    icon_double_tap_action: optional(actionConfigStruct),
    features: optional(array(any())),
    features_position: optional(enums(["bottom", "inline"])),
    time_format: optional(timeFormatConfigStruct),
  })
);

interface TileCardFormData extends TileCardConfig {
  content_layout: "horizontal" | "vertical";
}

export class TileCardEditor implements LovelaceConfigEditor<
  TileCardConfig,
  TileCardFormData
> {
  public configKeyOrder = Object.keys(cardConfigStruct.schema);

  public schemaDependencies = ["entity", "state_content"];

  public assertConfig(config: TileCardConfig): void {
    assert(config, cardConfigStruct);
  }

  public configToData(config: TileCardConfig): TileCardFormData {
    const { vertical, ...rest } = config;

    const data: TileCardFormData = {
      ...rest,
      content_layout: vertical ? "vertical" : "horizontal",
      features_position: config.features_position ?? "bottom",
    };

    if (!data.features?.length) {
      delete data.features;
    }

    return data;
  }

  public dataToConfig(data: TileCardFormData): TileCardConfig {
    const { content_layout, ...rest } = data;

    const config: TileCardConfig = { ...rest };

    if (content_layout === "vertical") {
      config.vertical = true;
    }

    if (!config.state_content) {
      delete config.state_content;
    }

    if (!config.features) {
      delete config.features;
    }

    return config;
  }

  public getSchema(
    data: TileCardFormData,
    hass: HomeAssistant
  ): LovelaceConfigEditorSchema {
    const entityId = data.entity;
    const stateObj = entityId ? hass.states[entityId] : undefined;

    const hasTimestamp = stateContentHasTimestamp(
      entityId,
      stateObj,
      data.state_content
    );
    const hasDate = stateContentHasDate(entityId, stateObj, data.state_content);

    const timeFormatVisible = hasTimestamp || hasDate;

    return {
      tabs: [
        {
          name: "essentials",
          schema: [
            { name: "entity", selector: { entity: {} } },
            {
              name: "name",
              selector: { entity_name: {} },
              context: { entity: "entity" },
            },
            {
              name: "state_content",
              selector: { ui_state_content: { allow_context: true } },
              context: { filter_entity: "entity" },
            },
            {
              name: "time_format",
              visible: timeFormatVisible,
              selector: {
                ui_time_format: { date_only: hasDate && !hasTimestamp },
              },
            },
            {
              name: "features",
              selector: { ui_card_features: {} },
              context: { entity_id: "entity" },
            },
          ],
        },
        {
          name: "appearance",
          schema: [
            {
              name: "icon_color",
              type: "expandable",
              expanded: true,
              flatten: true,
              schema: [
                {
                  name: "",
                  type: "grid",
                  schema: [
                    {
                      name: "icon",
                      selector: { icon: {} },
                      context: { icon_entity: "entity" },
                    },
                    colorSchema,
                  ],
                },
              ],
            },
            {
              name: "structure",
              type: "expandable",
              expanded: true,
              flatten: true,
              schema: [
                {
                  name: "content_layout",
                  required: true,
                  selector: {
                    select: {
                      mode: "box",
                      translation_key: "content_layout",
                      options: ["horizontal", "vertical"],
                    },
                  },
                },
                {
                  name: "features_position",
                  required: true,
                  visible: [
                    { field: "features", operator: "exists" },
                    {
                      field: "content_layout",
                      operator: "not_eq",
                      value: "vertical",
                    },
                  ],
                  selector: {
                    select: {
                      mode: "box",
                      translation_key: "features_position",
                      options: ["bottom", "inline"],
                    },
                  },
                },
              ],
            },
            {
              name: "more",
              type: "expandable",
              expanded: true,
              flatten: true,
              schema: [
                { name: "show_entity_picture", selector: { boolean: {} } },
                { name: "hide_state", selector: { boolean: {} } },
              ],
            },
          ],
        },
      ],
    };
  }

  public getActions(data: TileCardFormData): LovelaceConfigEditorActions {
    const defaultIconTapAction = data.entity
      ? getEntityDefaultTileIconAction(data.entity)
      : "more-info";

    return {
      tap_action: { default: "more-info" },
      icon_tap_action: { default: defaultIconTapAction },
      hold_action: { optional: true },
      icon_hold_action: { optional: true },
      double_tap_action: { optional: true },
      icon_double_tap_action: { optional: true },
    };
  }
}
