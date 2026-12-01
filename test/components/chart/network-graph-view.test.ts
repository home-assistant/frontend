import { describe, expect, it } from "vitest";
import type {
  FollowRoam,
  GraphView,
} from "../../../src/components/chart/network-graph-view";
import {
  easeInOutCubic,
  fitRoam,
  labelReach,
  layoutBounds,
  layoutRoam,
  partialRoam,
  remainingFraction,
  roamSource,
  selectedNodeRoam,
  TREE_LABEL_ROOM,
} from "../../../src/components/chart/network-graph-view";

// A graphRoam pans first and then zooms around the origin
const applyRoamX = (x: number, roam: FollowRoam) =>
  roam.originX + (x + roam.dx - roam.originX) * (roam.zoom ?? 1);
const applyRoamY = (y: number, roam: FollowRoam) =>
  roam.originY + (y + roam.dy - roam.originY) * (roam.zoom ?? 1);

const forceView: GraphView = {
  width: 800,
  height: 600,
  zoom: 1,
  treeLayout: false,
};
const treeView: GraphView = { ...forceView, treeLayout: true };

describe("easeInOutCubic", () => {
  it("starts at 0, ends at 1 and passes the middle at 0.5", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
  });

  it("is symmetric and rises", () => {
    let previous = 0;
    for (let t = 0.05; t <= 1; t += 0.05) {
      expect(easeInOutCubic(t)).toBeGreaterThan(previous);
      expect(easeInOutCubic(t) + easeInOutCubic(1 - t)).toBeCloseTo(1);
      previous = easeInOutCubic(t);
    }
  });
});

describe("remainingFraction", () => {
  it("covers the eased part of the way when the target stays", () => {
    let covered = 0;
    let previousEased = 0;
    for (const progress of [0.1, 0.3, 0.6, 0.9, 1]) {
      const eased = easeInOutCubic(progress);
      covered += (1 - covered) * remainingFraction(eased, previousEased);
      previousEased = eased;
      expect(covered).toBeCloseTo(eased);
    }
    expect(covered).toBe(1);
  });

  it("covers the rest once the way is done", () => {
    expect(remainingFraction(1, 1)).toBe(1);
  });
});

describe("partialRoam", () => {
  // A graphRoam pans first and then zooms around the origin
  const applyRoam = (
    point: number,
    roam: { dx: number; zoom?: number; originX: number }
  ) => roam.originX + (point + roam.dx - roam.originX) * (roam.zoom ?? 1);

  it("moves a point that fraction of the way to the origin", () => {
    const roam = { dx: 300, dy: -120, zoom: 2.5, originX: 400, originY: 200 };
    const point = roam.originX - roam.dx;
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      const step = partialRoam(roam, fraction);
      expect(applyRoam(point, step)).toBeCloseTo(
        point + (roam.originX - point) * fraction
      );
    }
  });

  it("zooms that fraction of the way on a log scale", () => {
    const roam = { dx: 0, dy: 0, zoom: 4, originX: 0, originY: 0 };
    expect(partialRoam(roam, 0.5).zoom).toBeCloseTo(2);
  });

  it("is the whole roam at the end", () => {
    const roam = { dx: 10, dy: 20, zoom: 0.5, originX: 3, originY: 4 };
    expect(partialRoam(roam, 1)).toEqual(roam);
  });

  it("only pans without a zoom", () => {
    const step = partialRoam({ dx: 100, dy: 50, originX: 0, originY: 0 }, 0.25);
    expect(step.zoom).toBeUndefined();
    expect(step.dx).toBeCloseTo(25);
    expect(step.dy).toBeCloseTo(12.5);
  });
});

describe("roamSource", () => {
  it("is the point that the roam moves to the given point", () => {
    const roam = { dx: 120, dy: -40, zoom: 1.5, originX: 300, originY: 200 };
    const [x, y] = roamSource(roam, { x: 400, y: 250 });
    expect(applyRoamX(x, roam)).toBeCloseTo(400);
    expect(applyRoamY(y, roam)).toBeCloseTo(250);
  });
});

describe("labelReach", () => {
  it("is the distance from the node center to the right of the label", () => {
    expect(labelReach({ x: 110, width: 90 }, 100)).toBe(100);
  });
});

describe("layoutBounds", () => {
  it("spans the positions and skips missing ones", () => {
    expect(layoutBounds([[1, 5], undefined, [-3, 2], [4, -1]])).toEqual({
      left: -3,
      top: -1,
      right: 4,
      bottom: 5,
    });
  });

  it("is undefined without positions", () => {
    expect(layoutBounds([undefined])).toBeUndefined();
  });
});

describe("selectedNodeRoam in a force layout", () => {
  it("centers the node, zoomed in up to the max zoom", () => {
    expect(
      selectedNodeRoam(forceView, { x: 100, y: 100 }, [
        { x: 200, y: 100, size: 30 },
      ])
    ).toEqual({ dx: 300, dy: 200, zoom: 2, originX: 400, originY: 300 });
  });

  it("zooms out so the neighbors stay clear of the controls", () => {
    const roam = selectedNodeRoam(forceView, { x: 100, y: 100 }, [
      { x: 756, y: 100, size: 30 },
      { x: 100, y: 556, size: 30 },
    ]);
    expect(roam?.zoom).toBeCloseTo(0.5);
    expect(applyRoamX(756, roam!)).toBeCloseTo(800 - 72);
  });

  it("is undefined when the node is centered at its zoom", () => {
    expect(
      selectedNodeRoam({ ...forceView, zoom: 2 }, { x: 400, y: 300 }, [
        { x: 600, y: 300, size: 30 },
      ])
    ).toBeUndefined();
  });

  it("keeps all neighbors in view and leaves out the label", () => {
    const neighbors = [
      { x: -556, y: 100, size: 30 },
      { x: 150, y: 100, size: 30 },
    ];
    const roam = selectedNodeRoam(
      forceView,
      { x: 100, y: 100 },
      neighbors,
      500
    );
    expect(roam).toEqual(
      selectedNodeRoam(forceView, { x: 100, y: 100 }, neighbors)
    );
    // The neighbor to the left limits the zoom
    expect(roam?.zoom).toBeCloseTo(328 / 656);
  });
});

describe("selectedNodeRoam in a tree layout", () => {
  it("keeps the node left, with room for the labels of its children", () => {
    const roam = selectedNodeRoam(treeView, { x: 100, y: 300 }, [
      { x: 300, y: 300, size: 10 },
    ]);
    expect(roam?.originX).toBe(200);
    expect(roam?.dx).toBe(100);
    expect(roam?.dy).toBe(0);
    // The child ends the label room away from the right
    expect(applyRoamX(300, roam!)).toBeCloseTo(800 - TREE_LABEL_ROOM);
  });

  it("leaves out the parents", () => {
    const children = [{ x: 300, y: 300, size: 10 }];
    expect(
      selectedNodeRoam(treeView, { x: 100, y: 300 }, [
        { x: -1000, y: 0, size: 10 },
        ...children,
      ])
    ).toEqual(selectedNodeRoam(treeView, { x: 100, y: 300 }, children));
  });

  it("zooms so the label of the node fits before its children", () => {
    const roam = selectedNodeRoam(
      treeView,
      { x: 100, y: 300 },
      [{ x: 120, y: 300, size: 10 }],
      150
    );
    // The label, the spacing and half the child
    const labelRoom = 150 + 8 + 5;
    expect(applyRoamX(120, roam!) - applyRoamX(100, roam!)).toBeCloseTo(
      labelRoom
    );
  });

  it("keeps the label clear of children that do not all fit", () => {
    const roam = selectedNodeRoam(
      treeView,
      { x: 100, y: 300 },
      [
        { x: 300, y: -700, size: 30 },
        { x: 300, y: 300, size: 30 },
        { x: 300, y: 1300, size: 30 },
      ],
      200
    );
    // The label, the spacing and half the child
    expect(applyRoamX(300, roam!) - applyRoamX(100, roam!)).toBeCloseTo(
      200 + 8 + 15
    );
  });

  it("moves the node left for its label on a narrow view", () => {
    const children = [{ x: 120, y: 300, size: 10 }];
    expect(
      selectedNodeRoam(
        { ...treeView, width: 500 },
        { x: 100, y: 300 },
        children,
        150
      )?.originX
    ).toBe(500 - TREE_LABEL_ROOM - 163);
    expect(
      selectedNodeRoam(
        { ...treeView, width: 300 },
        { x: 100, y: 300 },
        children,
        150
      )?.originX
    ).toBe(32);
  });

  it("ignores the label without children", () => {
    expect(
      selectedNodeRoam(treeView, { x: 100, y: 300 }, [], 150)?.originX
    ).toBe(200);
  });

  it("zooms so the children get room between them", () => {
    const roam = selectedNodeRoam(treeView, { x: 100, y: 300 }, [
      { x: 300, y: 310, size: 20 },
      { x: 300, y: 300, size: 20 },
    ]);
    // Half of both nodes and the spacing
    expect(roam?.zoom).toBeCloseTo(28 / 10);
  });

  it("keeps a least gap for the labels of small children", () => {
    const roam = selectedNodeRoam(treeView, { x: 100, y: 300 }, [
      { x: 300, y: 300, size: 4 },
      { x: 300, y: 310, size: 4 },
    ]);
    expect(roam?.zoom).toBeCloseTo(24 / 10);
  });

  it("gives room to children that are less than a pixel apart", () => {
    const roam = selectedNodeRoam(treeView, { x: 100, y: 300 }, [
      { x: 300, y: 300, size: 20 },
      { x: 300, y: 300.4, size: 20 },
    ]);
    expect(roam?.zoom).toBeCloseTo(28 / 0.4);
  });

  it("skips children folded onto each other", () => {
    const roam = selectedNodeRoam(treeView, { x: 100, y: 300 }, [
      { x: 300, y: 300, size: 20 },
      { x: 300, y: 300, size: 20 },
    ]);
    expect(roam?.zoom).toBeCloseTo(360 / 200);
  });
});

describe("fitRoam", () => {
  it("fits the bounds centered between the margins", () => {
    const roam = fitRoam(forceView, {
      left: 100,
      top: 100,
      right: 600,
      bottom: 200,
    });
    // 656 of the width is left between the margins
    expect(roam?.zoom).toBeCloseTo(656 / 500);
    expect(applyRoamX(100, roam!)).toBeCloseTo(72);
    expect(applyRoamX(600, roam!)).toBeCloseTo(800 - 72);
    expect(applyRoamY(150, roam!)).toBeCloseTo(300);
  });

  it("zooms in no further than the max zoom", () => {
    const roam = fitRoam(
      { ...forceView, zoom: 1.5 },
      { left: 390, top: 290, right: 410, bottom: 310 }
    );
    expect(roam?.zoom).toBeCloseTo(2 / 1.5);
  });

  it("leaves room for the labels right of a tree", () => {
    const roam = fitRoam(treeView, {
      left: 0,
      top: 100,
      right: 976,
      bottom: 200,
    });
    expect(roam?.zoom).toBeCloseTo(0.5);
    expect(applyRoamX(0, roam!)).toBeCloseTo(72);
    expect(applyRoamX(976, roam!)).toBeCloseTo(800 - TREE_LABEL_ROOM);
  });

  it("shrinks the margins on a narrow view", () => {
    const view = { ...treeView, width: 320 };
    const roam = fitRoam(view, { left: 0, top: 0, right: 1000, bottom: 100 });
    // Half the width is left for the tree, the rest for the margins
    expect(roam?.zoom).toBeCloseTo(160 / 1000);
    expect(applyRoamX(0, roam!)).toBeCloseTo((160 * 72) / (72 + 240));
    expect(320 - applyRoamX(1000, roam!)).toBeCloseTo((160 * 240) / (72 + 240));
  });

  it("centers a force layout on a narrow view", () => {
    const roam = fitRoam(
      { ...forceView, width: 200 },
      { left: 0, top: 0, right: 1000, bottom: 100 }
    );
    expect(applyRoamX(500, roam!)).toBeCloseTo(100);
  });

  it("is undefined when the bounds fit already", () => {
    expect(
      fitRoam(
        { ...forceView, zoom: 2 },
        { left: 300, top: 250, right: 500, bottom: 350 }
      )
    ).toBeUndefined();
  });
});

describe("layoutRoam", () => {
  const bounds = { left: -50, top: -50, right: 50, bottom: 50 };
  const current = { scale: 1, x: 100, y: 50 };
  const initial = { scale: 2, x: 400, y: 300 };
  const currentBounds = { left: 50, top: 0, right: 150, bottom: 100 };

  it("goes back to the first view of the force layout", () => {
    const roam = layoutRoam(forceView, bounds, current, initial)!;
    for (const point of [-50, 0, 50]) {
      expect(applyRoamX(current.scale * point + current.x, roam)).toBeCloseTo(
        initial.scale * point + initial.x
      );
      expect(applyRoamY(current.scale * point + current.y, roam)).toBeCloseTo(
        initial.scale * point + initial.y
      );
    }
  });

  it("is undefined when the view is there already", () => {
    expect(layoutRoam(forceView, bounds, initial, initial)).toBeUndefined();
  });

  it("fits the nodes when they no longer fit in the first view", () => {
    const wider = { ...bounds, right: 200 };
    expect(layoutRoam(forceView, wider, current, initial)).toEqual(
      fitRoam(forceView, { ...currentBounds, right: 300 })
    );
  });

  it("fits the nodes without a first view", () => {
    expect(layoutRoam(forceView, bounds, current)).toEqual(
      fitRoam(forceView, currentBounds)
    );
  });

  it("fits a tree", () => {
    expect(layoutRoam(treeView, bounds, current, initial)).toEqual(
      fitRoam(treeView, currentBounds)
    );
  });
});
