import { mdiExclamationThick } from "@mdi/js";
import type {
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import type { TemplateResult } from "lit";
import { html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map";
import { computeDomain } from "../../../../../common/entity/compute_domain";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/tile/ha-tile-badge";
import { UNAVAILABLE, UNKNOWN } from "../../../../../data/entity/entity";
import type { HomeAssistantFormatters } from "../../../../../types";
import { renderClimateBadge } from "./tile-badge-climate";
import { renderHumidifierBadge } from "./tile-badge-humidifier";
import { renderPersonBadge } from "./tile-badge-person";

export type RenderBadgeFunction = (
  stateObj: HassEntityState,
  zoneStates: HassEntityStates | undefined,
  formatEntityAttributeValue: HomeAssistantFormatters["formatEntityAttributeValue"]
) => TemplateResult | typeof nothing;

export const renderTileBadge: RenderBadgeFunction = (
  stateObj,
  zoneStates,
  formatEntityAttributeValue
) => {
  if (stateObj.state === UNKNOWN) {
    return nothing;
  }
  if (stateObj.state === UNAVAILABLE) {
    return html`
      <ha-tile-badge
        style=${styleMap({
          "--tile-badge-background-color": "var(--orange-color)",
        })}
      >
        <ha-svg-icon .path=${mdiExclamationThick}></ha-svg-icon>
      </ha-tile-badge>
    `;
  }
  const domain = computeDomain(stateObj.entity_id);
  switch (domain) {
    case "person":
    case "device_tracker":
      return renderPersonBadge(
        stateObj,
        zoneStates,
        formatEntityAttributeValue
      );
    case "climate":
      return renderClimateBadge(
        stateObj,
        zoneStates,
        formatEntityAttributeValue
      );
    case "humidifier":
      return renderHumidifierBadge(
        stateObj,
        zoneStates,
        formatEntityAttributeValue
      );
    default:
      return nothing;
  }
};
