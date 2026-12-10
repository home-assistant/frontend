import type { HassEntityState } from "home-assistant-js-websocket";
import { html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map";
import { stateColorCss } from "../../../../../common/entity/state_color";
import "../../../../../components/ha-attribute-icon";
import "../../../../../components/tile/ha-tile-badge";
import type { ClimateEntity } from "../../../../../data/climate";
import { CLIMATE_HVAC_ACTION_TO_MODE } from "../../../../../data/climate";
import type { HomeAssistantFormatters } from "../../../../../types";

export const renderClimateBadge = (
  stateObj: HassEntityState,
  formatEntityAttributeValue: HomeAssistantFormatters["formatEntityAttributeValue"]
) => {
  const hvacAction = (stateObj as ClimateEntity).attributes.hvac_action;

  if (!hvacAction || hvacAction === "off") {
    return nothing;
  }

  return html`
    <ha-tile-badge
      role="img"
      aria-label=${formatEntityAttributeValue(stateObj, "hvac_action")}
      style=${styleMap({
        "--tile-badge-background-color": stateColorCss(
          stateObj,
          CLIMATE_HVAC_ACTION_TO_MODE[hvacAction]
        ),
      })}
    >
      <ha-attribute-icon .stateObj=${stateObj} attribute="hvac_action">
      </ha-attribute-icon>
    </ha-tile-badge>
  `;
};
