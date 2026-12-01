/**
 * A pan and zoom of the network graph view, as in a `graphRoam` action
 */
export interface FollowRoam {
  dx: number;
  dy: number;
  zoom?: number;
  originX: number;
  originY: number;
}

export const SELECTED_NODE_ANIMATION_DURATION = 800;

export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

/**
 * The part of the remaining way that a frame covers, so the view follows the
 * eased curve even when the target moves.
 */
export const remainingFraction = (eased: number, previousEased: number) =>
  previousEased >= 1 ? 1 : (eased - previousEased) / (1 - previousEased);

/**
 * The roam that covers a fraction of the way of a roam, so that a point that
 * the roam moves to its origin gets that fraction of the way there.
 */
export const partialRoam = (roam: FollowRoam, fraction: number): FollowRoam => {
  const zoom = roam.zoom === undefined ? undefined : roam.zoom ** fraction;
  // The zoom around the origin follows the pan and scales the distance to the
  // origin, so the pan makes up for it
  const pan = 1 - (1 - fraction) / (zoom ?? 1);
  return { ...roam, dx: roam.dx * pan, dy: roam.dy * pan, zoom };
};
