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

/**
 * The chart that a roam is computed for
 */
export interface GraphView {
  width: number;
  height: number;
  /** The zoom of the roam so far, 1 before any zoom */
  zoom: number;
  /** A tree that grows from left to right */
  treeLayout: boolean;
}

export interface ViewPoint {
  x: number;
  y: number;
}

export interface ViewNeighbor extends ViewPoint {
  /** Size of the symbol in pixels */
  size: number;
}

export interface ViewBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * From layout to pixels, the same scale for x and y
 */
export interface ViewTransform {
  scale: number;
  x: number;
  y: number;
}

export const SELECTED_NODE_ANIMATION_DURATION = 800;

export const SELECTED_NODE_MAX_ZOOM = 2;

// Keeps neighbors clear of the search field, buttons and legend
export const SELECTED_NODE_FIT_MARGIN = 72;

// In a tree layout, the place of the selected node as a part of the width,
// and the room for the labels of the neighbors to its right
export const TREE_SELECTED_NODE_X = 0.25;
export const TREE_LABEL_ROOM = 240;

// The place of a selected node in a tree layout that moved left to make room
// for its label
export const TREE_MIN_SELECTED_NODE_X = 32;

// The room between the children of a selected node in a tree layout and the
// least distance for their labels, also when they then no longer fit, e.g.
// many children on a phone
export const TREE_CHILD_SPACING = 8;
export const TREE_MIN_CHILD_GAP = 24;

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

/**
 * The point that a roam moves to the given point
 */
export const roamSource = (
  roam: FollowRoam,
  point: ViewPoint
): [number, number] => {
  const zoom = roam.zoom ?? 1;
  return [
    (point.x - roam.originX) / zoom + roam.originX - roam.dx,
    (point.y - roam.originY) / zoom + roam.originY - roam.dy,
  ];
};

// Undefined when the view would not move
const viewRoam = (
  dx: number,
  dy: number,
  zoom: number | undefined,
  originX: number,
  originY: number
): FollowRoam | undefined =>
  zoom === undefined && Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5
    ? undefined
    : { dx, dy, zoom, originX, originY };

/**
 * How far a label reaches to the right of the center of its node, in pixels.
 */
export const labelReach = (
  label: { x: number; width: number },
  nodeCenterX: number
) => label.x + label.width - nodeCenterX;

/**
 * The bounds of the given positions, or undefined without any
 */
export const layoutBounds = (
  positions: Iterable<readonly number[] | undefined>
): ViewBounds | undefined => {
  const bounds = {
    left: Infinity,
    top: Infinity,
    right: -Infinity,
    bottom: -Infinity,
  };
  for (const position of positions) {
    if (position) {
      bounds.left = Math.min(bounds.left, position[0]);
      bounds.right = Math.max(bounds.right, position[0]);
      bounds.top = Math.min(bounds.top, position[1]);
      bounds.bottom = Math.max(bounds.bottom, position[1]);
    }
  }
  return bounds.left > bounds.right ? undefined : bounds;
};

/**
 * The roam that puts the selected node in the center, zoomed so its neighbors
 * stay in view, or undefined when it is there already. A tree layout keeps the
 * node left instead, with room for its label and its children to the right.
 *
 * @param node the selected node in pixels
 * @param neighbors the nodes linked to it in pixels
 * @param nodeLabelReach how far the label of the node reaches to the right of
 * its center, see `labelReach`
 */
export const selectedNodeRoam = (
  view: GraphView,
  node: ViewPoint,
  neighbors: ViewNeighbor[],
  nodeLabelReach?: number
): FollowRoam | undefined => {
  const { width, zoom, treeLayout } = view;
  const { x, y } = node;
  const children = treeLayout
    ? neighbors.filter((neighbor) => neighbor.x > x)
    : [];
  // In a tree layout the label of the node gets room before its children,
  // as its nodes keep their size
  const labelRoom =
    children.length && nodeLabelReach
      ? nodeLabelReach +
        TREE_CHILD_SPACING +
        Math.max(...children.map((child) => child.size)) / 2
      : 0;
  // Its parents need not fit, so the node moves left to make room for its
  // label
  const anchorX = treeLayout
    ? Math.max(
        TREE_MIN_SELECTED_NODE_X,
        Math.min(
          width * TREE_SELECTED_NODE_X,
          width - TREE_LABEL_ROOM - labelRoom
        )
      )
    : width / 2;
  const centerY = view.height / 2;
  // Zoom so the neighbors stay in view
  const fitLeft = Math.max(anchorX - SELECTED_NODE_FIT_MARGIN, anchorX / 2);
  const rightRoom = width - anchorX;
  const fitRight = Math.max(
    rightRoom - (treeLayout ? TREE_LABEL_ROOM : SELECTED_NODE_FIT_MARGIN),
    rightRoom / 2
  );
  const fitY = Math.max(centerY - SELECTED_NODE_FIT_MARGIN, centerY / 2);
  let fitZoom = Infinity;
  // In a tree layout only the children have to fit
  for (const neighbor of treeLayout ? children : neighbors) {
    const fitX = neighbor.x > x ? fitRight : fitLeft;
    fitZoom = Math.min(
      fitZoom,
      (zoom * fitX) / Math.abs(neighbor.x - x),
      (zoom * fitY) / Math.abs(neighbor.y - y)
    );
  }
  let targetZoom = Math.min(SELECTED_NODE_MAX_ZOOM, fitZoom);
  // Many children rather go out of view than over the label or too close to
  // read. Their nodes keep their size, so only the gaps grow with the zoom.
  if (labelRoom) {
    const childDistance = Math.min(...children.map((child) => child.x - x));
    targetZoom = Math.max(targetZoom, (zoom * labelRoom) / childDistance);
  }
  const sortedChildren = [...children].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sortedChildren.length; i++) {
    const child = sortedChildren[i];
    const previous = sortedChildren[i - 1];
    const gap = child.y - previous.y;
    const needed = Math.max(
      TREE_MIN_CHILD_GAP,
      (child.size + previous.size) / 2 + TREE_CHILD_SPACING
    );
    // Hidden nodes fold onto their parent, at the same position
    if (gap > 0) {
      targetZoom = Math.max(targetZoom, (zoom * needed) / gap);
    }
  }
  const zoomChanged = Math.abs(zoom - targetZoom) >= 1e-3;
  return viewRoam(
    anchorX - x,
    centerY - y,
    // Any zoom, even 1, rescales every node and edge
    zoomChanged ? targetZoom / zoom : undefined,
    anchorX,
    centerY
  );
};

/**
 * The roam that fits the given bounds in pixels in the view, clear of the
 * controls, or undefined when they fit already. A tree layout grows to the
 * right, so its labels get room there.
 */
export const fitRoam = (
  view: GraphView,
  bounds: ViewBounds
): FollowRoam | undefined => {
  const { width, height } = view;
  const rightRoom = view.treeLayout
    ? TREE_LABEL_ROOM
    : SELECTED_NODE_FIT_MARGIN;
  const fitWidth = Math.max(
    width - SELECTED_NODE_FIT_MARGIN - rightRoom,
    width / 2
  );
  const fitHeight = Math.max(height - 2 * SELECTED_NODE_FIT_MARGIN, height / 2);
  const zoom = Math.min(
    fitWidth / (bounds.right - bounds.left),
    fitHeight / (bounds.bottom - bounds.top),
    SELECTED_NODE_MAX_ZOOM / view.zoom
  );
  // A narrow view shrinks the margins along with the fitted width
  const leftMargin =
    ((width - fitWidth) * SELECTED_NODE_FIT_MARGIN) /
    (SELECTED_NODE_FIT_MARGIN + rightRoom);
  const centerX = leftMargin + fitWidth / 2;
  const centerY = height / 2;
  return viewRoam(
    centerX - (bounds.left + bounds.right) / 2,
    centerY - (bounds.top + bounds.bottom) / 2,
    Math.abs(zoom - 1) >= 1e-3 ? zoom : undefined,
    centerX,
    centerY
  );
};

/**
 * The roam to the view of a layout that was switched to: the whole tree
 * layout, or the force layout as it first showed, as its nodes keep their
 * positions. When nodes shown since, e.g. of another legend category, do not
 * fit in that, the roam fits them.
 *
 * @param bounds the bounds of the nodes in the layout
 * @param current the transform of the view now
 * @param initial the transform of the view when the force layout first showed
 */
export const layoutRoam = (
  view: GraphView,
  bounds: ViewBounds,
  current: ViewTransform,
  initial?: ViewTransform
): FollowRoam | undefined => {
  const margin = SELECTED_NODE_FIT_MARGIN;
  if (
    view.treeLayout ||
    !initial ||
    initial.scale * bounds.left + initial.x < margin ||
    initial.scale * bounds.top + initial.y < margin ||
    initial.scale * bounds.right + initial.x > view.width - margin ||
    initial.scale * bounds.bottom + initial.y > view.height - margin
  ) {
    return fitRoam(view, {
      left: current.scale * bounds.left + current.x,
      top: current.scale * bounds.top + current.y,
      right: current.scale * bounds.right + current.x,
      bottom: current.scale * bounds.bottom + current.y,
    });
  }
  const zoom = initial.scale / current.scale;
  return viewRoam(
    initial.x - current.x,
    initial.y - current.y,
    Math.abs(zoom - 1) >= 1e-3 ? zoom : undefined,
    initial.x,
    initial.y
  );
};
