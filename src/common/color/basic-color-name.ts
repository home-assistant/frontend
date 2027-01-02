export type BasicColorName =
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "cyan"
  | "blue"
  | "purple"
  | "magenta"
  | "pink"
  | "white";

// Below this saturation, light looks white whatever its hue is
const WHITE_MAX_SATURATION = 0.2;

// Below this saturation, magenta and red look pink
const PINK_MAX_SATURATION = 0.5;

// Upper bound of the hue of each color, in degrees
const HUE_BOUNDS: [number, BasicColorName][] = [
  [15, "red"],
  [45, "orange"],
  [70, "yellow"],
  [160, "green"],
  [195, "cyan"],
  [255, "blue"],
  [285, "purple"],
  [320, "magenta"],
  [345, "pink"],
];

/**
 * Name the closest basic color of a hue (0-360) and saturation (0-1).
 * The value of HSV is left out, as that is the brightness of a light.
 */
export const hs2basicColorName = ([hue, saturation]: [
  number,
  number,
]): BasicColorName => {
  if (saturation < WHITE_MAX_SATURATION) {
    return "white";
  }
  const name = HUE_BOUNDS.find(([bound]) => hue < bound)?.[1] ?? "red";
  return saturation < PINK_MAX_SATURATION &&
    (name === "magenta" || name === "red")
    ? "pink"
    : name;
};
