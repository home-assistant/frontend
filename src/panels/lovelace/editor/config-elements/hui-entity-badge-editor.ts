import {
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
import { computeDomain } from "../../../../common/entity/compute_domain";
import {
  entityContentToParts,
  getDefaultStateContentParts,
} from "../../../../common/entity/entity_content";
import {
  entityContentHasDate,
  entityContentHasTimestamp,
} from "../../../../components/entity/render-entity-value";
import type { HomeAssistant } from "../../../../types";
import { migrateEntityBadgeConfig } from "../../badges/entity-badge-helpers";
import { DEFAULT_CONFIG, DISPLAY_TYPES } from "../../badges/hui-entity-badge";
import type { EntityBadgeConfig } from "../../badges/types";
import { timeFormatConfigStruct } from "../../components/types";
import type {
  LovelaceConfigEditor,
  LovelaceConfigEditorActions,
  LovelaceConfigEditorSchema,
} from "../../types";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceBadgeConfig } from "../structs/base-badge-struct";
import { entityContentStruct } from "../structs/entity-content-struct";
import { entityNameStruct } from "../structs/entity-name-struct";
import { colorSchema } from "./content-schema";

const badgeConfigStruct = assign(
  baseLovelaceBadgeConfig,
  object({
    entity: optional(string()),
    label: optional(entityContentStruct),
    content: optional(entityContentStruct),
    display_type: optional(enums(DISPLAY_TYPES)),
    name: optional(entityNameStruct),
    icon: optional(string()),
    state_content: optional(union([string(), array(string())])),
    color: optional(string()),
    show_name: optional(boolean()),
    show_state: optional(boolean()),
    show_icon: optional(boolean()),
    show_entity_picture: optional(boolean()),
    tap_action: optional(actionConfigStruct),
    hold_action: optional(actionConfigStruct),
    double_tap_action: optional(actionConfigStruct),
    time_format: optional(timeFormatConfigStruct),
    image: optional(string()), // For old badge config support
  })
);

export class EntityBadgeEditor implements LovelaceConfigEditor<EntityBadgeConfig> {
  public schemaDependencies = ["entity", "label", "content"];

  public assertConfig(config: EntityBadgeConfig): void {
    assert(config, badgeConfigStruct);
  }

  public normalizeConfig(config: EntityBadgeConfig): EntityBadgeConfig {
    return migrateEntityBadgeConfig(config);
  }

  public configToData(config: EntityBadgeConfig): EntityBadgeConfig {
    return {
      ...DEFAULT_CONFIG,
      ...config,
    };
  }

  public dataToConfig(data: EntityBadgeConfig): EntityBadgeConfig {
    const config: EntityBadgeConfig = { ...data };

    if (config.label === undefined) {
      delete config.label;
    }

    if (config.content === undefined) {
      delete config.content;
    }

    return config;
  }

  public getSchema(
    data: EntityBadgeConfig,
    hass: HomeAssistant
  ): LovelaceConfigEditorSchema {
    const entityId = data.entity;
    const stateObj = entityId ? hass.states[entityId] : undefined;

    const defaultContentParts = entityId
      ? getDefaultStateContentParts(computeDomain(entityId))
      : [];
    const lines = [
      entityContentToParts(data.label, []),
      entityContentToParts(data.content, defaultContentParts),
    ];

    const hasTimestamp = lines.some((parts) =>
      entityContentHasTimestamp(entityId, stateObj, parts)
    );
    const hasDate = lines.some((parts) =>
      entityContentHasDate(stateObj, parts)
    );

    const timeFormatVisible = hasTimestamp || hasDate;

    return {
      tabs: [
        {
          name: "essentials",
          schema: [
            { name: "entity", selector: { entity: {} } },
            {
              name: "label",
              selector: {
                ui_entity_content: {
                  drag_group: "badge-content",
                },
              },
              context: { entity: "entity" },
            },
            {
              name: "content",
              selector: {
                ui_entity_content: {
                  default_content: "state",
                  drag_group: "badge-content",
                },
              },
              context: { entity: "entity" },
            },
            {
              name: "time_format",
              visible: timeFormatVisible,
              selector: {
                ui_time_format: { date_only: hasDate && !hasTimestamp },
              },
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
              name: "more",
              type: "expandable",
              expanded: true,
              flatten: true,
              schema: [
                { name: "show_icon", selector: { boolean: {} } },
                {
                  name: "show_entity_picture",
                  visible: [
                    { field: "show_icon", operator: "not_eq", value: false },
                  ],
                  selector: { boolean: {} },
                },
              ],
            },
          ],
        },
      ],
    };
  }

  public getActions(): LovelaceConfigEditorActions {
    return {
      tap_action: { default: "more-info" },
      hold_action: { optional: true },
      double_tap_action: { optional: true },
    };
  }
}
