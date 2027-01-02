import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import { rgb2hs } from "../common/color/convert-color";
import {
  kelvin2mired,
  temperature2rgb,
} from "../common/color/convert-light-color";

export enum LightEntityFeature {
  EFFECT = 4,
  FLASH = 8,
  TRANSITION = 32,
}

export const enum LightColorMode {
  UNKNOWN = "unknown",
  ONOFF = "onoff",
  BRIGHTNESS = "brightness",
  COLOR_TEMP = "color_temp",
  HS = "hs",
  XY = "xy",
  RGB = "rgb",
  RGBW = "rgbw",
  RGBWW = "rgbww",
  WHITE = "white",
}

const modesSupportingColor = [
  LightColorMode.HS,
  LightColorMode.XY,
  LightColorMode.RGB,
  LightColorMode.RGBW,
  LightColorMode.RGBWW,
];

const modesSupportingBrightness = [
  ...modesSupportingColor,
  LightColorMode.COLOR_TEMP,
  LightColorMode.BRIGHTNESS,
  LightColorMode.WHITE,
];

export const lightSupportsColorMode = (
  entity: LightEntity,
  mode: LightColorMode
) => entity.attributes.supported_color_modes?.includes(mode) || false;

export const lightSupportsColor = (entity: LightEntity) =>
  entity.attributes.supported_color_modes?.some((mode) =>
    modesSupportingColor.includes(mode)
  ) || false;

export const lightIsInColorMode = (entity: LightEntity) =>
  entity.attributes.color_mode != null &&
  modesSupportingColor.includes(entity.attributes.color_mode);

export const lightSupportsBrightness = (entity: LightEntity) =>
  entity.attributes.supported_color_modes?.some((mode) =>
    modesSupportingBrightness.includes(mode)
  ) || false;

export const lightSupportsFavoriteColors = (entity: LightEntity) =>
  lightSupportsColor(entity) ||
  lightSupportsColorMode(entity, LightColorMode.COLOR_TEMP);

export const getLightCurrentModeRgbColor = (
  entity: LightEntity
): number[] | undefined =>
  entity.attributes.color_mode === LightColorMode.RGBWW
    ? entity.attributes.rgbww_color
    : entity.attributes.color_mode === LightColorMode.RGBW
      ? entity.attributes.rgbw_color
      : entity.attributes.rgb_color;

interface LightEntityAttributes extends HassEntityStateAttributeBase {
  min_color_temp_kelvin?: number;
  max_color_temp_kelvin?: number;
  brightness?: number;
  xy_color?: [number, number];
  hs_color?: [number, number];
  color_temp_kelvin?: number;
  rgb_color?: [number, number, number];
  rgbw_color?: [number, number, number, number];
  rgbww_color?: [number, number, number, number, number];
  effect?: string;
  effect_list?: string[] | null;
  supported_color_modes?: LightColorMode[];
  color_mode?: LightColorMode;
}

export interface LightEntity extends HassEntityStateBase {
  attributes: LightEntityAttributes;
}

export type LightColor =
  | {
      color_temp_kelvin: number;
    }
  | {
      hs_color: [number, number];
    }
  | {
      rgb_color: [number, number, number];
    }
  | {
      rgbw_color: [number, number, number, number];
    }
  | {
      rgbww_color: [number, number, number, number, number];
    };

export type LightControl = "brightness" | "color_temp" | "color";

/** A value of one of the light controls, like in the state attributes. */
export type LightControlValue =
  | { brightness: number }
  | { color_temp_kelvin: number }
  | { hs_color: [number, number] };

/**
 * What happened to a requested value:
 * - `sent`: the light didn't report it yet, but it had little time to respond.
 * - `late`: the light takes longer than usual to report it.
 * - `settling`: the light reported it, but it can still report other values.
 */
export type LightRequestStatus = "sent" | "late" | "settling";

/**
 * The current value of a light control, undefined when the light is not using
 * it, like the color temperature of a light that is showing a color.
 */
export const lightControlValue = (
  stateObj: LightEntity,
  control: LightControl
): LightControlValue | undefined => {
  const { attributes } = stateObj;
  if (stateObj.state !== "on") {
    return undefined;
  }
  if (control === "brightness") {
    return attributes.brightness
      ? { brightness: attributes.brightness }
      : undefined;
  }
  // Lights also report the color that matches their color temperature
  const isColorTemp = attributes.color_mode === LightColorMode.COLOR_TEMP;
  if (control === "color_temp") {
    return isColorTemp && attributes.color_temp_kelvin
      ? { color_temp_kelvin: attributes.color_temp_kelvin }
      : undefined;
  }
  if (isColorTemp) {
    return undefined;
  }
  if (attributes.color_mode === LightColorMode.WHITE) {
    return { hs_color: [0, 0] };
  }
  const rgb = getLightCurrentModeRgbColor(stateObj);
  if (!rgb) {
    return undefined;
  }
  const [hue, saturation] = rgb2hs(rgb.slice(0, 3) as [number, number, number]);
  return { hs_color: [hue, saturation * 100] };
};

const hsToPoint = ([hue, saturation]: [number, number]) => {
  const angle = (hue / 180) * Math.PI;
  return [Math.cos(angle) * saturation, Math.sin(angle) * saturation];
};

/**
 * Whether a light reached a requested value. Lights round values and convert
 * colors, so the reported value can be slightly off.
 */
export const lightValueReached = (
  current: LightControlValue,
  requested: LightControlValue
): boolean => {
  if ("brightness" in current && "brightness" in requested) {
    // 1%
    return Math.abs(current.brightness - requested.brightness) <= 2.55;
  }
  if ("color_temp_kelvin" in current && "color_temp_kelvin" in requested) {
    return (
      Math.abs(
        kelvin2mired(current.color_temp_kelvin) -
          kelvin2mired(requested.color_temp_kelvin)
      ) <= 1
    );
  }
  if ("hs_color" in current && "hs_color" in requested) {
    // Distance on the color wheel, which has a radius of 100
    const [x1, y1] = hsToPoint(current.hs_color);
    const [x2, y2] = hsToPoint(requested.hs_color);
    return Math.hypot(x1 - x2, y1 - y2) <= 10;
  }
  return false;
};

const COLOR_TEMP_COUNT = 4;
const DEFAULT_COLORED_COLORS = [
  { rgb_color: [127, 172, 255] }, // blue #7FACFF
  { rgb_color: [215, 150, 255] }, // purple #D796FF
  { rgb_color: [255, 158, 243] }, // pink #FF9EF3
  { rgb_color: [255, 110, 84] }, // red #FF6E54
] as LightColor[];

export const computeDefaultFavoriteColors = (
  stateObj: LightEntity
): LightColor[] => {
  const colors: LightColor[] = [];

  const supportsColorTemp = lightSupportsColorMode(
    stateObj,
    LightColorMode.COLOR_TEMP
  );

  const supportsColor = lightSupportsColor(stateObj);

  if (supportsColorTemp) {
    const min = stateObj.attributes.min_color_temp_kelvin!;
    const max = stateObj.attributes.max_color_temp_kelvin!;
    const step = (max - min) / (COLOR_TEMP_COUNT - 1);

    for (let i = 0; i < COLOR_TEMP_COUNT; i++) {
      colors.push({
        color_temp_kelvin: Math.round(min + step * i),
      });
    }
  } else if (supportsColor) {
    const min = 2000;
    const max = 6500;
    const step = (max - min) / (COLOR_TEMP_COUNT - 1);

    for (let i = 0; i < COLOR_TEMP_COUNT; i++) {
      colors.push({
        rgb_color: temperature2rgb(Math.round(min + step * i)),
      });
    }
  }

  if (supportsColor) {
    colors.push(...DEFAULT_COLORED_COLORS);
  }

  return colors;
};

declare global {
  interface HASSDomEvents {
    /**
     * The value that is being dragged, and the value that was requested until
     * the light settled on it.
     */
    "light-control-changed": {
      drag?: LightControlValue;
      request?: LightControlValue;
      status?: LightRequestStatus;
    };
  }
}
