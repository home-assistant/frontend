import type { EChartsType } from "echarts/core";
import type { GraphSeriesOption } from "echarts/charts";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state, query } from "lit/decorators";

import type {
  CallbackDataParams,
  TopLevelFormatterParams,
} from "echarts/types/dist/shared";
import { mdiFormatTextVariant, mdiGoogleCirclesGroup } from "@mdi/js";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../common/translations/localize";
import { reducedMotionContext } from "../../data/context";
import type { HaECOption } from "../../resources/echarts/echarts";
import "./ha-chart-base";
import type { HaChartBase } from "./ha-chart-base";
import { deepEqual } from "../../common/util/deep-equal";
import type {
  FollowRoam,
  GraphView,
  ViewNeighbor,
  ViewTransform,
} from "./network-graph-view";
import {
  easeInOutCubic,
  labelReach,
  layoutBounds,
  layoutRoam,
  partialRoam,
  remainingFraction,
  roamSource,
  SELECTED_NODE_ANIMATION_DURATION,
  selectedNodeRoam,
} from "./network-graph-view";
import { NetworkStyleFadeController } from "./network-style-fade-controller";

export interface NetworkNode {
  id: string;
  name?: string;
  context?: string;
  category?: number;
  value?: number;
  symbolSize?: number;
  symbol?: string;
  itemStyle?: {
    color?: string;
    borderColor?: string;
    borderWidth?: number;
    opacity?: number;
  };
  label?: {
    position?: "left" | "right" | "top" | "bottom";
    show?: boolean;
    fontWeight?: "normal" | "bold";
    fontSize?: number;
    distance?: number;
  };
  /**
   * False for a node that does not get the dark border of a clicked node
   */
  selectable?: boolean;
  fixed?: boolean;
  /**
   * Distance from the center, where 0 is the center and 1 is the edge
   */
  polarDistance?: number;
  x?: number;
  y?: number;
}

export interface NetworkLink {
  source: string;
  target: string;
  value?: number;
  reverseValue?: number;
  lineStyle?: {
    width?: number;
    color?: string;
    type?: "solid" | "dashed" | "dotted";
    opacity?: number;
  };
  symbolSize?: number | number[];
  symbol?: string;
  label?: {
    show?: boolean;
    formatter?: string;
  };
  ignoreForceLayout?: boolean;
}

export interface NetworkData {
  nodes: NetworkNode[];
  links: NetworkLink[];
  categories?: { name: string; symbol: string }[];
}

const PHYSICS_DISABLE_THRESHOLD = 512;

const LAYOUT_ANIMATION_THRESHOLD = 100;

// Every event of a change of the legend selection, each with the whole
// selection
const LEGEND_SELECT_EVENTS = [
  "legendselectchanged",
  "legendselected",
  "legendunselected",
  "legendselectall",
  "legendinverseselect",
];

const FOLLOW_ROAM = "follow-selected-node";

// The nodes of another layout move for at most this many ms
const LAYOUT_ANIMATION_TIMEOUT = 1000;

// A frame that takes longer, such as the first one after new data, advances
// the animation by at most this, so the acceleration is not skipped
const MAX_ANIMATION_FRAME_TIME = 1000 / 30;

type Displayable = ReturnType<
  ReturnType<EChartsType["getZr"]>["storage"]["getDisplayList"]
>[number];

// eslint-disable-next-line @typescript-eslint/naming-convention, @typescript-eslint/consistent-type-imports
let GraphChart: typeof import("echarts/lib/chart/graph/install");

@customElement("ha-network-graph")
export class HaNetworkGraph extends LitElement {
  public chart?: EChartsType;

  @property({ attribute: false }) public data!: NetworkData;

  @property({ attribute: false }) public tooltipFormatter?: (
    params: TopLevelFormatterParams
  ) => TemplateResult | typeof nothing | null;

  /**
   * Optional callback that returns additional searchable strings for a node.
   * These are matched against the search filter in addition to the node's name and context.
   */
  @property({ attribute: false }) public searchableAttributes?: (
    nodeId: string
  ) => string[];

  @property({ attribute: false }) public searchFilter = "";

  /**
   * Id of a node to highlight. The view centers on it, zoomed so its neighbors
   * stay visible, and follows it until the user moves the view.
   */
  @property({ attribute: false }) public selectedNode?: string;

  /**
   * Highlight the neighbors of a node on hover and fade the rest.
   */
  @property({ attribute: false }) public hoverFocus = true;

  /**
   * Distance in pixels from the center of a node within which a click next to
   * it still clicks the node, so small nodes are easier to hit. 0 is off.
   * Such a click fires a `chart-click` with only `dataType` and `data.id`.
   */
  @property({ attribute: false }) public nodeClickRadius = 0;

  /**
   * Names of the legend categories that are switched off. Keep it up to date
   * with `network-legend-changed`, or leave it out to let the legend keep its
   * own selection.
   */
  @property({ attribute: false }) public hiddenCategories?: string[];

  /**
   * Lay the nodes out as a tree that grows from left to right: each node at
   * the x and y of the data, without the force layout or positions saved from
   * it. The selected node is kept left with room for its label and children.
   */
  @property({ attribute: false }) public treeLayout = false;

  /**
   * Fade colors and borders when the data changes. Off for graphs that update
   * often, whose nodes and links would be fading most of the time.
   */
  @property({ attribute: false }) public animateStyleChanges = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _highlightedNodes?: Set<string>;

  @state()
  @consume({ context: reducedMotionContext, subscribe: true })
  private _reducedMotion = false;

  @state() private _physicsEnabled?: boolean;

  @state() private _showLabels = true;

  // Without the force layout until the nodes moved back to their positions in
  // it, as the first step of the force layout stops their animation
  @state() private _settlingLayout = false;

  // Not reactive: a new series option starts the layout again, so a drop only
  // reaches the option with the next render
  private _nodePositions: Record<string, { x: number; y: number }> = {};

  // Dragged nodes stay where they are dropped, the force layout moves the others
  private _pinnedNodes: string[] = [];

  // Names of the legend categories that are switched off. Not reactive: the
  // legend lays the graph out itself, only the layout animation threshold
  // needs a render
  private _hiddenCategories: string[] = [];

  private _dragNode?: string;

  private _dragMoved = false;

  private _dragTarget?: Displayable;

  private _followSelectedNode = false;

  private _followedChart?: EChartsType;

  private _cancelSettledHide?: () => void;

  private _selectAnimationFrame?: number;

  private _stopWaitingForLayout?: () => void;

  // From a switch between the tree and the force layout until its nodes moved
  private _layoutSwitching = false;

  // How the force layout first showed its nodes, which the view goes back to
  // after the tree layout
  private _initialForceView?: ViewTransform;

  private _selectAnimationLastFrame?: number;

  private _selectAnimationElapsed = 0;

  private _selectAnimationEased = 0;

  @query("ha-chart-base") private _baseChart?: HaChartBase;

  constructor() {
    super();
    // Adds itself to the controllers of this element
    new NetworkStyleFadeController(this, {
      chart: () => this._baseChart,
      data: () => this.data,
      enabled: () => this.animateStyleChanges && !this._reducedMotion,
    });
    if (!GraphChart) {
      import("echarts/lib/chart/graph/install").then((module) => {
        GraphChart = module;
        this.requestUpdate();
      });
    }
  }

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    super.willUpdate(changedProperties);
    if (this._physicsEnabled === undefined && this.data?.nodes?.length > 1) {
      this._physicsEnabled =
        this.data.nodes.length <= PHYSICS_DISABLE_THRESHOLD;
    }
    // Before the first render, which counts the visible nodes
    if (changedProperties.has("hiddenCategories") && this.hiddenCategories) {
      this._hiddenCategories = this.hiddenCategories;
    }
    if (changedProperties.get("treeLayout") !== undefined) {
      if (this.treeLayout) {
        // The force layout comes back from here
        this._saveNodePositions();
      } else if (!this._reducedMotion && this._baseChart) {
        this._settlingLayout = true;
      }
    }
  }

  protected render() {
    if (!GraphChart || !this.data.nodes?.length) {
      return nothing;
    }

    const isMobile = window.matchMedia(
      "all and (max-width: 450px), all and (max-height: 500px)"
    ).matches;

    const hasHighlightedNodes =
      this._highlightedNodes && this._highlightedNodes.size > 0;

    return html`<ha-chart-base
      .data=${this._getSeries(
        this.data,
        !this.treeLayout &&
          !this._settlingLayout &&
          (this._physicsEnabled ?? false),
        this._reducedMotion,
        this._showLabels,
        isMobile,
        hasHighlightedNodes,
        this.selectedNode,
        this.hoverFocus,
        this.treeLayout,
        this._nodePositions,
        this._pinnedNodes,
        this._fewVisibleNodes()
      )}
      .options=${this._createOptions(
        this.data?.categories,
        this.hiddenCategories
      )}
      height="100%"
      .extraComponents=${[GraphChart]}
      @chart-setup=${this._handleChartSetup}
      @chart-click=${this._handleBaseChartClick}
    >
      <slot name="search" slot="search"></slot>
      <slot name="button" slot="button"></slot>
      ${
        this.treeLayout
          ? nothing
          : html`<ha-icon-button
              slot="button"
              class=${this._physicsEnabled ? "active" : "inactive"}
              .ariaPressed=${this._physicsEnabled ? "true" : "false"}
              .path=${mdiGoogleCirclesGroup}
              @click=${this._togglePhysics}
              label=${this._localize(
                "ui.panel.config.common.graph.toggle_physics"
              )}
            ></ha-icon-button>`
      }
      <ha-icon-button
        slot="button"
        class=${this._showLabels ? "active" : "inactive"}
        .ariaPressed=${this._showLabels ? "true" : "false"}
        .path=${mdiFormatTextVariant}
        @click=${this._toggleLabels}
        label=${this._localize("ui.panel.config.common.graph.toggle_labels")}
      ></ha-icon-button>
    </ha-chart-base>`;
  }

  private _createOptions = memoizeOne(
    (
      categories?: NetworkData["categories"],
      hiddenCategories?: string[]
    ): HaECOption => ({
      tooltip: {
        trigger: "item",
        confine: true,
        formatter: this.tooltipFormatter,
      },
      legend: {
        show: !!categories?.length,
        data: categories?.map((category) => ({
          ...category,
          icon: category.symbol,
        })),
        // Every category, as a category left out keeps its last selection
        ...(hiddenCategories && {
          selected: Object.fromEntries(
            (categories ?? []).map((category) => [
              category.name,
              !hiddenCategories.includes(category.name),
            ])
          ),
        }),
        bottom: 8,
      },
      dataZoom: {
        type: "inside",
        filterMode: "none",
      },
    }),
    deepEqual
  );

  protected updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties);
    if (changedProperties.has("searchFilter")) {
      const filter = this.searchFilter;
      if (!filter) {
        this._highlightedNodes = undefined;
      } else {
        const lowerFilter = filter.toLowerCase();
        const matchingIds = new Set<string>();
        for (const node of this.data.nodes) {
          if (this._nodeMatchesFilter(node, lowerFilter)) {
            matchingIds.add(node.id);
          }
        }
        this._highlightedNodes = matchingIds;
      }
      this._applyHighlighting();
      this._updateMouseoverHandler();
    }
    // Another layout moves every node, so the view moves along. A roam while
    // ECharts moves the nodes draws the edges at their end at once, so
    // following the selected node waits for the nodes. A drag or zoom in the
    // meantime still stops following.
    if (changedProperties.get("treeLayout") !== undefined) {
      this._layoutSwitching = true;
      this._followSelectedNode = !!this.selectedNode;
      this._stopSelectAnimation();
      this._updateFollowing();
      const finish = () => {
        this._layoutSwitching = false;
        this._settlingLayout = false;
        this._centerOnSelectedNode();
      };
      const baseChart = this._baseChart;
      if (!baseChart) {
        // Nothing is drawn, so nothing moves
        finish();
      } else {
        baseChart.updateComplete.then(() => {
          this._moveViewToLayout();
          this._afterLayoutAnimation(finish);
        });
      }
    } else if (changedProperties.has("selectedNode")) {
      this._moveToSelectedNode();
    }
  }

  private _afterLayoutAnimation(callback: () => void) {
    this._stopWaitingForLayout?.();
    const chart = this._baseChart?.chart;
    if (!chart || chart.isDisposed() || this._reducedMotion) {
      callback();
      return;
    }
    const done = () => {
      this._stopWaitingForLayout?.();
      callback();
    };
    const timeout = window.setTimeout(done, LAYOUT_ANIMATION_TIMEOUT);
    chart.on("finished", done);
    this._stopWaitingForLayout = () => {
      clearTimeout(timeout);
      chart.off("finished", done);
      this._stopWaitingForLayout = undefined;
    };
  }

  // A new center and zoom of the series moves the view in the same animation
  // as the nodes, as ECharts animates the transform of the group they are in
  private _moveViewToLayout() {
    const chart = this._baseChart?.chart;
    const series = this._getGraphSeries(chart);
    const view = series?.coordinateSystem;
    const roam =
      chart &&
      view &&
      (this.selectedNode
        ? this._selectedNodeRoam(chart)
        : this._layoutRoam(chart));
    if (!roam) {
      return;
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
  }

  // From layout to pixels
  private _viewTransform(chart: EChartsType): ViewTransform {
    const [x, y] = chart.convertToPixel({ seriesId: "network" }, [0, 0]);
    const [x1] = chart.convertToPixel({ seriesId: "network" }, [1, 0]);
    return { scale: x1 - x, x, y };
  }

  private _captureInitialForceView = () => {
    const chart = this._baseChart?.chart;
    // Not while the view moves after a switch from the tree layout
    if (
      this._initialForceView ||
      this.treeLayout ||
      this._settlingLayout ||
      this._layoutSwitching ||
      this._selectAnimationFrame !== undefined ||
      !chart ||
      chart.isDisposed() ||
      !this._getGraphSeries(chart)?.forceLayout
    ) {
      return;
    }
    this._initialForceView = this._viewTransform(chart);
    chart.off("finished", this._captureInitialForceView);
  };

  private _graphView(chart: EChartsType, series: any): GraphView {
    return {
      width: chart.getWidth(),
      height: chart.getHeight(),
      zoom: series.coordinateSystem.getRoamTransform()[0],
      treeLayout: this.treeLayout,
    };
  }

  private _layoutRoam(chart: EChartsType): FollowRoam | undefined {
    const series = this._getGraphSeries(chart);
    if (!series?.coordinateSystem) {
      return undefined;
    }
    const positions: (number[] | undefined)[] = [];
    series.getGraph().eachNode((node: any) => {
      positions.push(node.getLayout());
    });
    const bounds = layoutBounds(positions);
    return bounds
      ? layoutRoam(
          this._graphView(chart, series),
          bounds,
          this._viewTransform(chart),
          this._initialForceView
        )
      : undefined;
  }

  private _moveToSelectedNode() {
    this._followSelectedNode = !!this.selectedNode;
    this._stopSelectAnimation();
    // Without a chart yet there is no view to glide from. A layout switch
    // moves the view to the node once its nodes moved.
    if (
      this.selectedNode &&
      this._baseChart?.chart &&
      !this._reducedMotion &&
      !this._layoutSwitching
    ) {
      this._selectAnimationFrame = requestAnimationFrame(this._animateView);
    }
    this._updateFollowing();
  }

  private _nodeMatchesFilter(node: NetworkNode, lowerFilter: string): boolean {
    if (node.name?.toLowerCase().includes(lowerFilter)) {
      return true;
    }
    if (node.context?.toLowerCase().includes(lowerFilter)) {
      return true;
    }
    if (node.id?.toLowerCase().includes(lowerFilter)) {
      return true;
    }
    if (this.searchableAttributes) {
      const extraValues = this.searchableAttributes(node.id);
      for (const value of extraValues) {
        if (value?.toLowerCase().includes(lowerFilter)) {
          return true;
        }
      }
    }
    return false;
  }

  private _getSeries = memoizeOne(
    (
      data: NetworkData,
      physicsEnabled: boolean,
      reducedMotion: boolean,
      showLabels: boolean,
      isMobile: boolean,
      hasHighlightedNodes?: boolean,
      selectedNode?: string,
      hoverFocus = true,
      treeLayout = false,
      nodePositions: Record<string, { x: number; y: number }> = {},
      pinnedNodes: string[] = [],
      fewVisibleNodes = true
    ) => ({
      id: "network",
      type: "graph",
      layout: physicsEnabled ? "force" : "none",
      // Nodes of a tree keep their size, like the labels, so a zoom spreads
      // the rows instead of growing the nodes into each other
      nodeScaleRatio: treeLayout ? 0 : 0.6,
      draggable: true,
      roam: true,
      roamTrigger: "global",
      selectedMode: "single",
      label: {
        show: showLabels,
        position: "right",
        formatter: (params: CallbackDataParams) => {
          const node = params.data as NetworkNode;
          if (node.context) {
            return `{primary|${node.name ?? ""}}\n{secondary|${node.context}}`;
          }
          return node.name ?? "";
        },
        rich: {
          // inherits the node label font, so a node can override it
          primary: {},
          secondary: {
            fontSize: 12,
            color: getComputedStyle(document.body).getPropertyValue(
              "--secondary-text-color"
            ),
            lineHeight: 16,
          },
        },
      },
      emphasis: {
        focus: hasHighlightedNodes
          ? "self"
          : isMobile || !hoverFocus
            ? "none"
            : "adjacency",
      },
      force: {
        repulsion: [400, 600],
        edgeLength: [200, 350],
        gravity: 0.05,
        layoutAnimation: !reducedMotion && fewVisibleNodes,
      },
      edgeSymbol: ["none", "arrow"],
      edgeSymbolSize: 10,
      data: this._getSeriesData(
        data.nodes,
        data.links,
        treeLayout ? {} : nodePositions,
        pinnedNodes,
        selectedNode
      ),
      links: data.links.map((link) => ({
        ...link,
        value: link.reverseValue
          ? Math.max(link.value ?? 0, link.reverseValue)
          : link.value,
        // remove arrow for bidirectional links
        symbolSize: link.reverseValue ? 1 : link.symbolSize, // 0 doesn't work
      })),
      categories: data.categories || [],
    }),
    deepEqual
  );

  // The legend leaves the nodes of hidden categories out of the layout
  private _fewVisibleNodes() {
    const hidden = this._hiddenCategories;
    const visibleNodes = hidden.length
      ? this.data.nodes.filter(
          (node) =>
            node.category === undefined ||
            !hidden.includes(this.data.categories?.[node.category]?.name ?? "")
        ).length
      : this.data.nodes.length;
    return visibleNodes < LAYOUT_ANIMATION_THRESHOLD;
  }

  private _getSeriesData = memoizeOne(
    (
      nodes: NetworkNode[],
      links: NetworkLink[],
      nodePositions: Record<string, { x: number; y: number }>,
      pinnedNodes: string[],
      selectedNode?: string
    ) =>
      this._getPositionedNodes(nodes, links, nodePositions).map((node) => {
        const selected = node.id === selectedNode;
        return {
          id: node.id,
          name: node.name,
          context: node.context,
          category: node.category,
          value: node.value,
          symbolSize: node.symbolSize || 30,
          symbol: node.symbol || "circle",
          itemStyle: selected
            ? { ...node.itemStyle, borderWidth: 3 }
            : node.itemStyle || {},
          label: selected ? { ...node.label, fontWeight: "bold" } : node.label,
          select: node.selectable === false ? { disabled: true } : undefined,
          fixed: node.fixed || pinnedNodes.includes(node.id),
          x: node.x,
          y: node.y,
        } as NonNullable<GraphSeriesOption["data"]>[number];
      }),
    deepEqual
  );

  private _getPositionedNodes(
    nodes: NetworkNode[],
    links: NetworkLink[],
    nodePositions: Record<string, { x: number; y: number }>
  ) {
    const containerWidth = this.clientWidth;
    const containerHeight = this.clientHeight;

    const positionedNodes: NetworkNode[] = nodes.map((node) => ({ ...node }));
    positionedNodes.forEach((node) => {
      if (nodePositions[node.id]) {
        node.x = nodePositions[node.id].x;
        node.y = nodePositions[node.id].y;
      }
      if (node.polarDistance === 0) {
        if (node.x == null && node.y == null) {
          node.x = containerWidth / 2;
          node.y = containerHeight / 2;
        }
        this._positionNodeNeighbors(
          node,
          positionedNodes,
          links,
          nodePositions
        );
      }
    });
    positionedNodes.forEach((node) => {
      // set positions for unconnected nodes
      if (node.polarDistance && node.x == null && node.y == null) {
        // set the position of the node at polarDistance from the center in a random direction
        const angle = Math.random() * 2 * Math.PI;
        node.x =
          ((Math.cos(angle) * containerWidth) / 2) * node.polarDistance +
          containerWidth / 2;
        node.y =
          ((Math.sin(angle) * containerHeight) / 2) * node.polarDistance +
          containerHeight / 2;
        // save the random position
        this._nodePositions[node.id] = {
          x: node.x,
          y: node.y,
        };
      }
    });
    return positionedNodes;
  }

  private _positionNodeNeighbors(
    node: NetworkNode,
    nodes: NetworkNode[],
    links: NetworkLink[],
    nodePositions: Record<string, { x: number; y: number }>,
    parentId?: string,
    minAngle = 0,
    maxAngle = Math.PI * 2
  ) {
    const neighbors = links
      .map((l) =>
        l.source === node.id && l.target !== parentId && !l.ignoreForceLayout
          ? nodes.find((n) => n.id === l.target)
          : l.target === node.id &&
              l.source !== parentId &&
              !l.ignoreForceLayout
            ? nodes.find((n) => n.id === l.source)
            : null
      )
      .filter(Boolean) as NetworkNode[];
    if (!neighbors.length) {
      return;
    }
    const angle = Math.abs(maxAngle - minAngle) / neighbors.length;
    const toContinue: { neighbor: NetworkNode; angle: number }[] = [];
    neighbors.forEach((neighbor, i) => {
      if (neighbor.x == null && neighbor.y == null) {
        const nodeAngle = minAngle + angle * i + angle / 2;
        toContinue.push({ neighbor, angle: nodeAngle });
        if (nodePositions[neighbor.id]) {
          neighbor.x = nodePositions[neighbor.id].x;
          neighbor.y = nodePositions[neighbor.id].y;
        } else {
          neighbor.x = node.x! + (Math.cos(nodeAngle) * this.clientWidth) / 4;
          neighbor.y = node.y! + (Math.sin(nodeAngle) * this.clientHeight) / 4;
        }
      }
    });
    toContinue.forEach(({ neighbor, angle: neighborAngle }) => {
      this._positionNodeNeighbors(
        neighbor,
        nodes,
        links,
        nodePositions,
        node.id,
        neighborAngle - Math.PI / 2,
        neighborAngle + Math.PI / 2
      );
    });
  }

  private _applyHighlighting() {
    const chart = this._baseChart?.chart;
    if (!chart) {
      return;
    }
    // Reset all nodes to normal opacity first
    chart.dispatchAction({ type: "downplay" });

    const highlighted = this._highlightedNodes;
    if (!highlighted || highlighted.size === 0) {
      return;
    }
    const dataIndices: number[] = [];
    this.data.nodes.forEach((node, index) => {
      if (highlighted.has(node.id)) {
        dataIndices.push(index);
      }
    });
    if (dataIndices.length > 0) {
      chart.dispatchAction({ type: "highlight", dataIndex: dataIndices });
    }
  }

  private _emphasisGuardHandler?: () => void;

  private _updateMouseoverHandler() {
    const chart = this._baseChart?.chart;
    if (!chart) {
      return;
    }

    // When there are highlighted nodes, re-apply highlighting on hover
    // and mouseout to prevent hover from overriding the search state
    if (this._highlightedNodes && this._highlightedNodes.size > 0) {
      if (this._emphasisGuardHandler) {
        // Guard already set
        return;
      }
      this._emphasisGuardHandler = () => {
        this._applyHighlighting();
      };
      chart.on("mouseover", this._emphasisGuardHandler);
      chart.on("mouseout", this._emphasisGuardHandler);
    } else {
      if (!this._emphasisGuardHandler) {
        return;
      }
      chart.off("mouseover", this._emphasisGuardHandler);
      chart.off("mouseout", this._emphasisGuardHandler);
      this._emphasisGuardHandler = undefined;
    }
  }

  // Fired for every drawn frame, so the page can place things next to nodes
  // while the graph moves, and stays idle when it does not
  private _handleRendered = () => {
    fireEvent(this, "network-graph-rendered");
  };

  private _handleChartSetup() {
    const chart = this._baseChart?.chart;
    chart?.getZr().on("click", this._handleEmptyClick);
    chart?.on("mousedown", this._handleNodeMouseDown);
    chart?.getZr().on("dragstart", this._handleDragStart);
    chart?.getZr().on("drag", this._handleDrag);
    chart?.getZr().on("dragend", this._handleDragEnd);
    chart?.on("finished", this._captureInitialForceView);
    chart?.on("rendered", this._handleRendered);
    for (const event of LEGEND_SELECT_EVENTS) {
      chart?.on(event, this._handleLegendChange);
    }
    const legend = (
      chart?.getOption() as
        { legend?: { selected?: Record<string, boolean> }[] } | undefined
    )?.legend?.[0];
    this._setHiddenCategories(legend?.selected ?? {});
    // A recreated chart, e.g. after a theme change, lacks the drops since the
    // last render
    this.requestUpdate();
    this._updateFollowing();
    // The base chart drew the first frame before the listener was added
    this._handleRendered();
  }

  private _handleLegendChange = (params: unknown) => {
    const { selected } = params as { selected: Record<string, boolean> };
    const fewVisibleNodes = this._fewVisibleNodes();
    this._setHiddenCategories(selected);
    if (this._fewVisibleNodes() !== fewVisibleNodes) {
      // The new series option lays out again from where the nodes are now.
      // The positions of a tree would overwrite those of the force layout.
      if (!this.treeLayout) {
        this._saveNodePositions();
      }
      this.requestUpdate();
    }
    fireEvent(this, "network-legend-changed", {
      hidden: this._hiddenCategories,
    });
  };

  private _setHiddenCategories(selected: Record<string, boolean>) {
    this._hiddenCategories = Object.keys(selected).filter(
      (name) => !selected[name]
    );
  }

  // A click next to a small node hits nothing, or a link that runs to its
  // center, so it clicks the nearest node within nodeClickRadius instead
  private _handleEmptyClick = (ev: {
    target?: unknown;
    offsetX: number;
    offsetY: number;
  }) => {
    if (!ev.target) {
      this._clickNearestNode(ev.offsetX, ev.offsetY);
    }
  };

  // The base chart forwards a click on a link, which is replaced by the node
  // click, so the page gets one click
  private _handleBaseChartClick = (
    ev: HASSDomEvent<HASSDomEvents["chart-click"]>
  ) => {
    const { dataType, event } = ev.detail;
    if (
      dataType === "edge" &&
      event &&
      this._clickNearestNode(event.offsetX, event.offsetY)
    ) {
      ev.stopPropagation();
    }
  };

  // Returns whether a node was clicked
  private _clickNearestNode(offsetX: number, offsetY: number): boolean {
    const chart = this._baseChart?.chart;
    if (!this.nodeClickRadius || !chart || chart.isDisposed()) {
      return false;
    }
    const series = this._getGraphSeries(chart);
    let nearest: { id: string; distance: number } | undefined;
    series?.getGraph().eachNode((node: any) => {
      const layout: number[] | undefined = node.getLayout();
      if (!layout) {
        return;
      }
      const [x, y] = chart.convertToPixel({ seriesId: "network" }, layout);
      const distance = Math.hypot(x - offsetX, y - offsetY);
      if (
        distance <= this.nodeClickRadius &&
        (!nearest || distance < nearest.distance)
      ) {
        nearest = { id: node.id, distance };
      }
    });
    if (!nearest) {
      return false;
    }
    fireEvent(this, "chart-click", {
      dataType: "node",
      data: { id: nearest.id },
    } as unknown as HASSDomEvents["chart-click"]);
    return true;
  }

  private _handleNodeMouseDown = (params: {
    dataType?: string;
    data?: unknown;
  }) => {
    this._dragNode =
      params.dataType === "node" ? (params.data as NetworkNode).id : undefined;
    this._dragMoved = false;
  };

  // The dragged element gets the drag before the ECharts handler of its node
  private _handleDragStart = (ev: { target?: Displayable }) => {
    this._dragTarget?.off("drag", this._handleNodeDrag);
    this._dragTarget = ev.target;
    this._dragTarget?.on("drag", this._handleNodeDrag);
  };

  // Without layout animation, the ECharts handler runs the whole force layout
  // on every move, which puts the node back before it reads its position. So
  // the node moves here, and the other nodes stay where they are.
  private _handleNodeDrag = (ev: { cancelBubble?: boolean }) => {
    const chart = this._baseChart?.chart;
    const series = this._getGraphSeries(chart);
    const node =
      this._dragNode === undefined
        ? undefined
        : series?.getGraph().getNodeById(this._dragNode);
    if (
      !chart ||
      !node ||
      !series.forceLayout ||
      series.get(["force", "layoutAnimation"])
    ) {
      return;
    }
    ev.cancelBubble = true;
    const data = series.getData();
    const el = data.getItemGraphicEl(node.dataIndex);
    data.setItemLayout(node.dataIndex, [el.x, el.y]);
    // A new layout run starts from here, e.g. after a legend change
    if (series.preservedPoints) {
      series.preservedPoints[node.id] = [el.x, el.y];
    }
    series.forceLayout.setFixed(node.dataIndex);
    for (const edge of node.edges) {
      const source: number[] | undefined = edge.node1.getLayout();
      const target: number[] | undefined = edge.node2.getLayout();
      // The nodes of hidden legend categories have no layout
      if (source && target) {
        edge.setLayout([[...source], [...target]]);
      }
    }
    // @ts-ignore private method but no other way to draw the new layout
    chart.getViewOfSeriesModel(series).updateLayout(series);
    // The handlers of the chart miss the drag now
    chart.getZr().handler.trigger("drag", ev);
  };

  private _handleDrag = () => {
    this._dragMoved = true;
  };

  private _handleDragEnd = () => {
    const id = this._dragNode;
    const moved = this._dragMoved;
    this._dragNode = undefined;
    this._dragMoved = false;
    this._dragTarget?.off("drag", this._handleNodeDrag);
    this._dragTarget = undefined;
    // The positions of a tree come from the data, not from the force layout.
    // A click also ends a drag, which releases a pinned node in ECharts
    if (this.treeLayout || !id || (!moved && !this._pinnedNodes.includes(id))) {
      return;
    }
    this._pinNodeInChart(id);
    if (!this._pinnedNodes.includes(id)) {
      this._pinnedNodes = [...this._pinnedNodes, id];
    }
    this._saveNodePositions();
  };

  // A new series option would start the layout again, so the pin goes into
  // the running force layout, and into the item option that ECharts lays out
  // from again, e.g. on a legend change
  private _pinNodeInChart(id: string) {
    const series = this._getGraphSeries();
    const node = series?.getGraph().getNodeById(id);
    if (!node) {
      return;
    }
    series.forceLayout?.setFixed(node.dataIndex);
    const [x, y] = node.getLayout();
    Object.assign(series.getData().getRawDataItem(node.dataIndex), {
      fixed: true,
      x,
      y,
    });
  }

  private _updateFollowing() {
    const chart = this._followSelectedNode ? this._baseChart?.chart : undefined;
    if (chart !== this._followedChart) {
      const previous = this._followedChart;
      if (previous && !previous.isDisposed()) {
        previous.off("rendered", this._centerOnSelectedNode);
        previous.off("graphroam", this._handleGraphRoam);
        previous.getZr().off("drag", this._stopFollowing);
      }
      chart?.on("rendered", this._centerOnSelectedNode);
      chart?.on("graphroam", this._handleGraphRoam);
      chart?.getZr().on("drag", this._stopFollowing);
      this._followedChart = chart;
    }
    this._centerOnSelectedNode();
  }

  private _stopFollowing = () => {
    this._followSelectedNode = false;
    this._stopSelectAnimation();
    this._updateFollowing();
  };

  // Moves the view to a newly selected node in steps, so the user can follow
  // the change. The remaining distance is measured each frame, as the node can
  // still move.
  private _animateView = (now: number) => {
    if (this._selectAnimationLastFrame !== undefined) {
      this._selectAnimationElapsed += Math.min(
        now - this._selectAnimationLastFrame,
        MAX_ANIMATION_FRAME_TIME
      );
    }
    this._selectAnimationLastFrame = now;
    const progress = Math.min(
      1,
      this._selectAnimationElapsed / SELECTED_NODE_ANIMATION_DURATION
    );
    const eased = easeInOutCubic(progress);
    const fraction =
      progress >= 1 ? 1 : remainingFraction(eased, this._selectAnimationEased);
    this._selectAnimationEased = eased;
    const chart = this._followedChart;
    const roam = chart && this._selectedNodeRoam(chart);
    if (chart && roam) {
      chart.dispatchAction({
        type: "graphRoam",
        from: FOLLOW_ROAM,
        seriesId: "network",
        ...partialRoam(roam, fraction),
      });
    }
    if (progress < 1) {
      this._selectAnimationFrame = requestAnimationFrame(this._animateView);
      return;
    }
    this._stopSelectAnimation();
  };

  private _stopSelectAnimation() {
    if (this._selectAnimationFrame !== undefined) {
      cancelAnimationFrame(this._selectAnimationFrame);
    }
    this._selectAnimationFrame = undefined;
    this._selectAnimationLastFrame = undefined;
    this._selectAnimationElapsed = 0;
    this._selectAnimationEased = 0;
  }

  // A roam dispatched while ECharts renders is queued, so a flag set around
  // dispatchAction would be cleared before the event fires
  private _handleGraphRoam = (ev: unknown) => {
    if ((ev as { from?: string }).from !== FOLLOW_ROAM) {
      this._stopFollowing();
    }
  };

  /**
   * The position of a node in pixels within the graph, or undefined when the
   * node is not drawn.
   */
  public getNodePosition(id: string): { x: number; y: number } | undefined {
    const chart = this._baseChart?.chart;
    if (!chart || chart.isDisposed()) {
      return undefined;
    }
    const series = this._getGraphSeries(chart);
    const node = series?.getGraph().getNodeById(id);
    if (!node) {
      return undefined;
    }
    // The layout already holds where a moving node ends up, the drawn symbol
    // where it is now
    const transform: number[] | null | undefined = series
      .getData()
      .getItemGraphicEl(node.dataIndex)
      ?.getComputedTransform();
    if (transform) {
      return { x: transform[4], y: transform[5] };
    }
    const position: number[] | undefined = node.getLayout();
    if (!position) {
      return undefined;
    }
    const [x, y] = chart.convertToPixel({ seriesId: "network" }, position);
    return { x, y };
  }

  public hideTooltip(): void {
    const chart = this._baseChart?.chart;
    if (!chart || chart.isDisposed()) {
      return;
    }
    chart.dispatchAction({ type: "hideTip" });
    this._cancelSettledHide?.();
    // A resize waits for running animations and shows the tooltip again, so
    // it is hidden once more when the chart has settled. Without a resize it
    // would hide the next tooltip, so moving the pointer cancels it.
    const zr = chart.getZr();
    const hideWhenSettled = () => {
      this._cancelSettledHide?.();
      chart.dispatchAction({ type: "hideTip" });
    };
    const cancel = () => {
      chart.off("finished", hideWhenSettled);
      zr.off("mousemove", cancel);
      this._cancelSettledHide = undefined;
    };
    chart.on("finished", hideWhenSettled);
    zr.on("mousemove", cancel);
    this._cancelSettledHide = cancel;
  }

  private _centerOnSelectedNode = () => {
    const chart = this._followedChart;
    // While the view moves to a new node, the animation follows it, and while
    // the layout switches, the view moves along with the nodes
    if (
      !chart ||
      this._selectAnimationFrame !== undefined ||
      this._layoutSwitching
    ) {
      return;
    }
    const roam = this._selectedNodeRoam(chart);
    if (roam) {
      chart.dispatchAction({
        type: "graphRoam",
        from: FOLLOW_ROAM,
        seriesId: "network",
        ...roam,
      });
    }
  };

  private _selectedNodeRoam(chart: EChartsType): FollowRoam | undefined {
    const series = this._getGraphSeries(chart);
    const node = series?.getGraph().getNodeById(this.selectedNode);
    const position: number[] | undefined = node?.getLayout();
    if (!position) {
      return undefined;
    }
    const toPixel = (point: number[]) =>
      chart.convertToPixel({ seriesId: "network" }, point);
    const [x, y] = toPixel(position);
    const neighbors: ViewNeighbor[] = [];
    for (const edge of node.edges) {
      const neighborNode = edge.node1 === node ? edge.node2 : edge.node1;
      const neighbor: number[] | undefined = neighborNode.getLayout();
      if (neighbor) {
        const [neighborX, neighborY] = toPixel(neighbor);
        const size = neighborNode.getVisual("symbolSize");
        neighbors.push({
          x: neighborX,
          y: neighborY,
          size: Array.isArray(size) ? size[1] : (size ?? 0),
        });
      }
    }
    return selectedNodeRoam(
      this._graphView(chart, series),
      { x, y },
      neighbors,
      this.treeLayout ? this._labelReach(series, node) : undefined
    );
  }

  // How far the shown label of a node reaches to the right of its center in
  // pixels, which does not change with a zoom
  private _labelReach(series: any, node: any): number | undefined {
    const symbolPath = series
      .getData()
      .getItemGraphicEl(node.dataIndex)
      ?.getSymbolPath?.();
    const label = symbolPath?.getTextContent?.();
    const center = symbolPath?.getComputedTransform?.();
    if (!label || label.ignore || !center) {
      return undefined;
    }
    const rect = label.getBoundingRect().clone();
    rect.applyTransform(label.getComputedTransform());
    return labelReach(rect, center[4]);
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopSelectAnimation();
    this._stopWaitingForLayout?.();
    // The layout no longer settles, so physics would stay off and the view
    // would not follow on return
    this._settlingLayout = false;
    this._layoutSwitching = false;
    if (this._emphasisGuardHandler) {
      this._baseChart?.chart?.off("mouseover", this._emphasisGuardHandler);
      this._baseChart?.chart?.off("mouseout", this._emphasisGuardHandler);
      this._emphasisGuardHandler = undefined;
    }
  }

  private _togglePhysics() {
    this._saveNodePositions();
    this._pinnedNodes = [];
    this._physicsEnabled = !this._physicsEnabled;
  }

  private _toggleLabels() {
    this._showLabels = !this._showLabels;
  }

  private _saveNodePositions() {
    // Nodes that are not drawn keep their earlier position
    const positions = { ...this._nodePositions };
    this._getGraphSeries()
      ?.getGraph()
      .eachNode((node: any) => {
        const layout = node.getLayout();
        if (layout) {
          positions[node.id] = {
            x: layout[0],
            y: layout[1],
          };
        }
      });
    this._nodePositions = positions;
  }

  private _getGraphSeries(chart = this._baseChart?.chart): any {
    if (!chart || chart.isDisposed()) {
      return undefined;
    }
    // @ts-ignore private method but no other way to get the graph
    return chart.getModel().getSeriesByIndex(0);
  }

  static styles = css`
    :host {
      display: block;
      position: relative;
    }
    ha-chart-base {
      height: 100%;
      --chart-max-height: 100%;
    }

    ha-icon-button,
    ::slotted(ha-icon-button) {
      margin-inline-end: var(--ha-space-3);
    }
    ha-icon-button.inactive,
    ::slotted(ha-icon-button.inactive) {
      color: var(--state-inactive-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-network-graph": HaNetworkGraph;
  }
  interface HASSDomEvents {
    "node-selected": { id: string };
    // The names of the legend categories that are switched off
    "network-legend-changed": { hidden: string[] };
    "network-graph-rendered": undefined;
  }
}
