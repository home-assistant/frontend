import type { HassEntityState } from "home-assistant-js-websocket";
import { DOMAINS_TOGGLE } from "../../../../common/const";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { computeEntityPicture } from "../../../../common/entity/compute_entity_picture";
import {
  entityNameToContent,
  type EntityContent,
} from "../../../../common/entity/entity_content";
import { stateContentToContent } from "../../../../common/entity/legacy_state_content";
import { cameraUrlWithWidthHeight } from "../../../../data/camera";
import type { HomeAssistantConnection } from "../../../../types";
import type { ActionConfigParams } from "../../common/handle-action";
import { hasAction } from "../../common/has-action";
import type { TileActionsConfig, TileCardConfig } from "../types";

export const getEntityDefaultTileIconAction = (entityId: string) => {
  const domain = computeDomain(entityId);

  const supportsIconAction =
    DOMAINS_TOGGLE.has(domain) ||
    ["button", "input_button", "scene"].includes(domain);

  return supportsIconAction ? "toggle" : "none";
};

export const getTileActionDefaults = (
  entityId: string
): Pick<TileActionsConfig, "tap_action" | "icon_tap_action"> => ({
  tap_action: { action: "more-info" },
  icon_tap_action: { action: getEntityDefaultTileIconAction(entityId) },
});

export const hasTileCardAction = (config?: TileActionsConfig) =>
  !config?.tap_action ||
  hasAction(config.tap_action) ||
  hasAction(config.hold_action) ||
  hasAction(config.double_tap_action);

export const hasTileIconAction = (config?: TileActionsConfig) =>
  !config?.icon_tap_action ||
  hasAction(config.icon_tap_action) ||
  hasAction(config.icon_hold_action) ||
  hasAction(config.icon_double_tap_action);

export const getTileIconActionConfig = (
  entity: string,
  config: TileActionsConfig
): ActionConfigParams => ({
  entity,
  tap_action: config.icon_tap_action,
  hold_action: config.icon_hold_action,
  double_tap_action: config.icon_double_tap_action,
});

export const getTileImageUrl = (
  hassUrl: HomeAssistantConnection["hassUrl"],
  stateObj: HassEntityState,
  size = 80
): string | undefined => {
  const entityPicture = computeEntityPicture(stateObj);

  if (!entityPicture) {
    return undefined;
  }

  const imageUrl = hassUrl(entityPicture);

  return computeDomain(stateObj.entity_id) === "camera"
    ? cameraUrlWithWidthHeight(imageUrl, size, size)
    : imageUrl;
};

const legacyStateToContent = (
  hideState: boolean | undefined,
  stateContent: string | string[] | undefined
): EntityContent | undefined => {
  if (hideState) {
    return [];
  }
  return stateContentToContent(stateContent);
};

export const migrateTileCardConfig = (
  config: TileCardConfig
): TileCardConfig => {
  const { name, hide_state, state_content, ...rest } = config;
  if (
    name === undefined &&
    hide_state === undefined &&
    state_content === undefined
  ) {
    return config;
  }
  const newConfig: TileCardConfig = { ...rest };
  const primary = config.primary ?? entityNameToContent(name);
  const secondary =
    config.secondary ?? legacyStateToContent(hide_state, state_content);
  if (primary !== undefined) {
    newConfig.primary = primary;
  }
  if (secondary !== undefined) {
    newConfig.secondary = secondary;
  }
  return newConfig;
};
