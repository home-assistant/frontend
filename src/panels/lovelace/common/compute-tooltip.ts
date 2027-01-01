import type { HassEntityState } from "home-assistant-js-websocket";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type { ActionConfig } from "../../../data/lovelace/config/action";
import type { HomeAssistantFormatters } from "../../../types";

interface Config {
  entity?: string;
  title?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

function computeActionTooltip(
  localize: LocalizeFunc,
  state: string,
  config: ActionConfig,
  isHold: boolean
) {
  if (!config || !config.action || config.action === "none") {
    return "";
  }

  let tooltip = isHold
    ? localize("ui.panel.lovelace.cards.picture-elements.hold")
    : localize("ui.panel.lovelace.cards.picture-elements.tap");

  switch (config.action) {
    case "navigate":
      tooltip += ` ${localize(
        "ui.panel.lovelace.cards.picture-elements.navigate_to",
        { location: config.navigation_path }
      )}`;
      break;
    case "url":
      tooltip += ` ${localize("ui.panel.lovelace.cards.picture-elements.url", {
        url_path: config.url_path,
      })}`;
      break;
    case "toggle":
      tooltip += ` ${localize(
        "ui.panel.lovelace.cards.picture-elements.toggle",
        { name: state }
      )}`;
      break;
    case "call-service":
    case "perform-action":
      tooltip += ` ${localize(
        "ui.panel.lovelace.cards.picture-elements.perform_action",
        { name: config.perform_action || config.service }
      )}`;
      break;
    case "more-info":
      tooltip += ` ${localize(
        "ui.panel.lovelace.cards.picture-elements.more_info",
        { name: state }
      )}`;
      break;
  }

  return tooltip;
}

export const computeTooltip = (
  localize: LocalizeFunc,
  formatEntityName: HomeAssistantFormatters["formatEntityName"],
  config: Config,
  stateObj: HassEntityState | undefined
): string => {
  if (config.title === null) {
    return "";
  }

  if (config.title) {
    return config.title;
  }

  let stateName = "";

  if (config.entity) {
    stateName = stateObj ? formatEntityName(stateObj) : config.entity;
  }

  if (!config.tap_action && !config.hold_action) {
    return stateName;
  }

  const tapTooltip = config.tap_action
    ? computeActionTooltip(localize, stateName, config.tap_action, false)
    : "";
  const holdTooltip = config.hold_action
    ? computeActionTooltip(localize, stateName, config.hold_action, true)
    : "";

  const newline = tapTooltip && holdTooltip ? "\n" : "";

  return tapTooltip + newline + holdTooltip;
};
