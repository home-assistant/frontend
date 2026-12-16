import { assert, assign, boolean, object, optional, string } from "superstruct";
import type {
  EntityBadgeConfig,
  StateLabelBadgeConfig,
} from "../../badges/types";
import { actionConfigStruct } from "../structs/action-struct";
import { baseLovelaceBadgeConfig } from "../structs/base-badge-struct";
import { EntityBadgeEditor } from "./hui-entity-badge-editor";

const badgeConfigStruct = assign(
  baseLovelaceBadgeConfig,
  object({
    entity: optional(string()),
    name: optional(string()),
    icon: optional(string()),
    color: optional(string()),
    show_entity_picture: optional(boolean()),
    tap_action: optional(actionConfigStruct),
    show_name: optional(boolean()),
    image: optional(string()),
  })
);

export class StateLabelBadgeEditor extends EntityBadgeEditor {
  public override assertConfig(
    config: StateLabelBadgeConfig | EntityBadgeConfig
  ): void {
    assert(config, badgeConfigStruct);
  }

  public override configToData(
    config: StateLabelBadgeConfig | EntityBadgeConfig
  ): EntityBadgeConfig {
    return super.configToData({
      type: "entity",
      entity: config.entity,
      color: config.color,
      show_name: config.show_name ?? true,
    });
  }
}
