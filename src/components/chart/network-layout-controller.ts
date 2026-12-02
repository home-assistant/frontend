import type {
  ReactiveController,
  ReactiveControllerHost,
} from "@lit/reactive-element/reactive-controller";
import type { EChartsType } from "echarts/core";
import type { HaChartBase } from "./ha-chart-base";
import type {
  FollowRoam,
  GraphView,
  NodeSizeStart,
  SizedViewTransform,
  ViewTransform,
} from "./network-graph-view";
import {
  layoutBounds,
  layoutRoam,
  nodeSizeAlong,
  roamSource,
} from "./network-graph-view";

// The nodes of another layout move for at most this many ms
export const LAYOUT_ANIMATION_TIMEOUT = 1000;

export const graphSeries = (chart: EChartsType | undefined): any => {
  if (!chart || chart.isDisposed()) {
    return undefined;
  }
  // @ts-ignore private method but no other way to get the graph
  return chart.getModel().getSeriesByIndex(0);
};

export const graphView = (
  chart: EChartsType,
  series: any,
  treeLayout: boolean
): GraphView => ({
  width: chart.getWidth(),
  height: chart.getHeight(),
  zoom: series.coordinateSystem.getRoamTransform()[0],
  treeLayout,
});

// From layout to pixels
const viewTransform = (chart: EChartsType): ViewTransform => {
  const [x, y] = chart.convertToPixel({ seriesId: "network" }, [0, 0]);
  const [x1] = chart.convertToPixel({ seriesId: "network" }, [1, 0]);
  return { scale: x1 - x, x, y };
};

// The nodes and the group that ECharts moves them in with the view
const nodeGroups = (chart: EChartsType) => {
  const series = graphSeries(chart);
  if (!series?.coordinateSystem) {
    return undefined;
  }
  const data = series.getData();
  const node = data.getItemGraphicEl(0);
  const viewGroup = node?.parent?.parent;
  return viewGroup ? { series, data, node, viewGroup } : undefined;
};

// How large the nodes are drawn now
const drawnNodeSize = (chart: EChartsType): NodeSizeStart | undefined => {
  const groups = nodeGroups(chart);
  return groups
    ? {
        viewScale: groups.viewGroup.scaleX,
        size: groups.node.scaleX * groups.viewGroup.scaleX,
      }
    : undefined;
};

// ECharts animates the scale of the view, but sets the nodes to their scale at
// its end at once, so they would jump in size and grow back. Called on each
// frame, before it is drawn.
const scaleNodesToView = (chart: EChartsType, start: NodeSizeStart) => {
  const groups = nodeGroups(chart);
  if (!groups) {
    return;
  }
  const { series, data, viewGroup } = groups;
  const viewScale: number = viewGroup.scaleX;
  // As ECharts sizes the nodes at the end
  const ratio = series.get("nodeScaleRatio") || 1;
  const endSize =
    (series.coordinateSystem.getRoamTransform()[0] - 1) * ratio + 1;
  const size = nodeSizeAlong(
    start,
    viewScale,
    viewTransform(chart).scale,
    endSize
  );
  data.eachItemGraphicEl((el: any) => {
    el?.setSymbolScale(size / viewScale);
  });
};

export interface NetworkLayoutControllerConfig {
  chart: () => HaChartBase | undefined;
  treeLayout: () => boolean;
  reducedMotion: () => boolean;
  selectedNode: () => string | undefined;
  /** The roam to the selected node, undefined when it is in view */
  selectedNodeRoam: (chart: EChartsType) => FollowRoam | undefined;
  /** Before the positions of the force layout make way for the tree */
  saveNodePositions: () => void;
  /** When the view starts to move to the selected node or another layout */
  moveStarted: () => void;
  /** When the view is free again */
  moveEnded: () => void;
}

/**
 * Moves the view of a network graph to a selected node, and along with the
 * nodes on a switch between the tree and the force layout. The view moves in
 * the same animation as the nodes, as ECharts animates the transform of the
 * group they are in.
 */
export class NetworkLayoutController implements ReactiveController {
  /**
   * Without the force layout until the nodes moved back to their positions in
   * it, as the first step of the force layout stops their animation
   */
  public settling = false;

  /**
   * While the view moves. A roam in the meantime would draw the edges at the
   * end of their animation at once.
   */
  public moving = false;

  private _host: ReactiveControllerHost;

  private _config: NetworkLayoutControllerConfig;

  private _treeLayout?: boolean;

  private _switched = false;

  // Each move replaces the one before, and waits for the nodes of a layout
  // switch that it replaces
  private _move = 0;

  private _layoutSwitch = false;

  private _stopWaiting?: () => void;

  // How the force layout first showed its nodes, which the view goes back to
  // after the tree layout
  private _initialForceView?: SizedViewTransform;

  constructor(
    host: ReactiveControllerHost,
    config: NetworkLayoutControllerConfig
  ) {
    this._host = host;
    this._config = config;
    host.addController(this);
  }

  public hostUpdate(): void {
    const treeLayout = this._config.treeLayout();
    const previous = this._treeLayout;
    this._treeLayout = treeLayout;
    if (previous === undefined || previous === treeLayout) {
      return;
    }
    this._switched = true;
    if (treeLayout) {
      // The force layout comes back from here
      this._config.saveNodePositions();
    } else if (!this._config.reducedMotion() && this._config.chart()) {
      this.settling = true;
    }
  }

  public hostUpdated(): void {
    if (this._switched) {
      this._switched = false;
      this._moveView(true);
    }
  }

  public hostDisconnected(): void {
    this._move++;
    this._stopWaiting?.();
    // The layout no longer settles, so physics would stay off and the view
    // would not follow on return
    this._layoutSwitch = false;
    this.settling = false;
    this.moving = false;
  }

  /**
   * Moves the view to the selected node, after the chart drew the change
   */
  public moveToSelectedNode() {
    this._moveView(false);
  }

  /**
   * Keeps the first view of the force layout. Call when the chart is set up.
   */
  public chartSetup(chart: EChartsType) {
    chart.on("finished", this._captureInitialForceView);
  }

  private _moveView(layoutSwitch: boolean) {
    const move = ++this._move;
    this._stopWaiting?.();
    this._layoutSwitch ||= layoutSwitch;
    this.moving = true;
    this._config.moveStarted();
    const done = () => {
      this._layoutSwitch = false;
      this.moving = false;
      if (this.settling) {
        this.settling = false;
        this._host.requestUpdate();
      }
      this._config.moveEnded();
    };
    const baseChart = this._config.chart();
    if (!baseChart) {
      // Nothing is drawn, so nothing moves
      done();
      return;
    }
    // Before the chart draws the change, which the nodes grow or shrink from
    const drawnSize = baseChart.chart && drawnNodeSize(baseChart.chart);
    baseChart.updateComplete.then(() => {
      if (move !== this._move) {
        return;
      }
      const chart = baseChart.chart;
      const moved = chart && this._setRoam(chart, this._layoutSwitch);
      // The nodes of another layout move also when the view stays
      if (moved || this._layoutSwitch) {
        this._afterAnimation(chart, done, drawnSize);
      } else {
        done();
      }
    });
  }

  // A new center and zoom of the series moves the view in the same animation
  // as the nodes. Returns whether the view moves.
  private _setRoam(chart: EChartsType, layoutSwitch: boolean): boolean {
    const series = graphSeries(chart);
    const view = series?.coordinateSystem;
    if (!view) {
      return false;
    }
    const roam = this._config.selectedNode()
      ? this._config.selectedNodeRoam(chart)
      : layoutSwitch
        ? this._layoutRoam(chart, series)
        : undefined;
    if (!roam) {
      return false;
    }
    const viewRect = view.getViewRect();
    const center = view.pointToData(
      roamSource(roam, {
        x: viewRect.x + viewRect.width / 2,
        y: viewRect.y + viewRect.height / 2,
      })
    );
    // The view keeps its zoom to itself, ECharts syncs it back to the option
    const currentZoom: number = series.get("zoom") ?? 1;
    chart.setOption({
      series: [{ id: "network", center, zoom: currentZoom * (roam.zoom ?? 1) }],
    });
    return true;
  }

  private _layoutRoam(chart: EChartsType, series: any) {
    const positions: (number[] | undefined)[] = [];
    series.getGraph().eachNode((node: any) => {
      positions.push(node.getLayout());
    });
    const bounds = layoutBounds(positions);
    return bounds
      ? layoutRoam(
          graphView(chart, series, this._config.treeLayout()),
          bounds,
          viewTransform(chart),
          this._initialForceView
        )
      : undefined;
  }

  private _afterAnimation(
    chart: EChartsType | undefined,
    callback: () => void,
    drawnSize?: NodeSizeStart
  ) {
    // Also without animation while the force layout moves the nodes, as
    // ECharts then shows each step at once
    if (!chart || !graphSeries(chart)?.isAnimationEnabled()) {
      callback();
      return;
    }
    const done = () => {
      this._stopWaiting?.();
      callback();
    };
    // Not every change of the layout ends in a finished event
    const timeout = window.setTimeout(done, LAYOUT_ANIMATION_TIMEOUT);
    chart.on("finished", done);
    const scaleNodes = () => {
      if (drawnSize) {
        scaleNodesToView(chart, drawnSize);
      }
    };
    const animation = chart.getZr().animation;
    animation.on("frame", scaleNodes);
    this._stopWaiting = () => {
      clearTimeout(timeout);
      chart.off("finished", done);
      animation.off("frame", scaleNodes);
      this._stopWaiting = undefined;
    };
  }

  private _captureInitialForceView = () => {
    const chart = this._config.chart()?.chart;
    // Not while the view moves after a switch from the tree layout
    if (
      this._initialForceView ||
      this._config.treeLayout() ||
      this.settling ||
      this.moving ||
      !chart ||
      !graphSeries(chart)?.forceLayout
    ) {
      return;
    }
    this._initialForceView = {
      ...viewTransform(chart),
      width: chart.getWidth(),
      height: chart.getHeight(),
    };
    chart.off("finished", this._captureInitialForceView);
  };
}
