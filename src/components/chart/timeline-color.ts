import type { HassEntityState } from "home-assistant-js-websocket";
import { getGraphColorByIndex } from "../../common/color/colors";
import { hex2rgb, lab2hex, rgb2lab } from "../../common/color/convert-color";
import { labBrighten } from "../../common/color/lab";
import { computeDomain } from "../../common/entity/compute_domain";
import { computeStateDomain } from "../../common/entity/compute_state_domain";
import { FIXED_DOMAIN_STATES } from "../../common/entity/get_states";
import { stateColorProperties } from "../../common/entity/state_color";
import { slugify } from "../../common/string/slugify";
import { UNAVAILABLE, UNKNOWN } from "../../data/entity/entity";
import { computeCssValue } from "../../resources/css-variables";

const DOMAIN_STATE_SHADES: Record<string, Record<string, number>> = {
  media_player: {
    paused: 0.5,
    idle: 1,
  },
  vacuum: {
    returning: 0.5,
  },
};

function computeTimelineStateColor(
  state: string,
  computedStyles: CSSStyleDeclaration,
  stateObj?: HassEntityState
): string | undefined {
  if (!stateObj || state === UNAVAILABLE) {
    return computeCssValue("--history-unavailable-color", computedStyles);
  }

  if (state === UNKNOWN) {
    return computeCssValue("--history-unknown-color", computedStyles);
  }

  const domain = computeDomain(stateObj.entity_id);

  // Zone states would all share --state-person-active-color, so only an
  // exact state variable may color them, like states of uncolored domains.
  const isZoneState =
    (domain === "person" || domain === "device_tracker") &&
    !((FIXED_DOMAIN_STATES[domain] || []) as readonly string[]).includes(state);
  const properties = isZoneState
    ? undefined
    : stateColorProperties(stateObj, state);

  if (!properties) {
    const stateKey = slugify(state, "_");
    const deviceClass = stateObj.attributes.device_class;
    return computeCssValue(
      [
        ...(deviceClass
          ? [`--state-${domain}-${deviceClass}-${stateKey}-color`]
          : []),
        `--state-${domain}-${stateKey}-color`,
      ],
      computedStyles
    );
  }

  const rgb = computeCssValue(properties, computedStyles);

  if (!rgb) return undefined;
  const shade = DOMAIN_STATE_SHADES[domain]?.[state] as number | number;
  if (!shade) {
    return rgb;
  }
  return lab2hex(labBrighten(rgb2lab(hex2rgb(rgb)), shade));
}

let colorIndex = 0;
const stateColorMap = new Map<string, string>();

function computeTimelineEnumColor(
  state: string,
  computedStyles: CSSStyleDeclaration,
  stateObj?: HassEntityState
): string | undefined {
  if (!stateObj) {
    return undefined;
  }
  const domain = computeStateDomain(stateObj);
  const states =
    FIXED_DOMAIN_STATES[domain] ||
    ((domain === "sensor" && stateObj.attributes.device_class === "enum") ||
    domain === "select" ||
    domain === "input_select"
      ? stateObj.attributes.options
      : undefined) ||
    [];
  const idx = states.indexOf(state);
  if (idx === -1) {
    return undefined;
  }
  return getGraphColorByIndex(idx, computedStyles);
}

function computeTimeLineGenericColor(
  state: string,
  computedStyles: CSSStyleDeclaration
): string {
  if (stateColorMap.has(state)) {
    return stateColorMap.get(state)!;
  }
  const color = getGraphColorByIndex(colorIndex, computedStyles);
  colorIndex++;
  stateColorMap.set(state, color);
  return color;
}

export function computeTimelineColor(
  state: string,
  computedStyles: CSSStyleDeclaration,
  stateObj?: HassEntityState
): string {
  return (
    computeTimelineStateColor(state, computedStyles, stateObj) ||
    computeTimelineEnumColor(state, computedStyles, stateObj) ||
    computeTimeLineGenericColor(state, computedStyles)
  );
}
