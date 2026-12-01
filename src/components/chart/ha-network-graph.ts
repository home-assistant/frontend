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
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../common/translations/localize";
import { reducedMotionContext } from "../../data/context";
import type { HaECOption } from "../../resources/echarts/echarts";
import "./ha-chart-base";
import type { HaChartBase } from "./ha-chart-base";
import { deepEqual } from "../../common/util/deep-equal";
import type { FollowRoam } from "./network-graph-view";
import {
  easeInOutCubic,
  partialRoam,
  remainingFraction,
  SELECTED_NODE_ANIMATION_DURATION,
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
  };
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

const SELECTED_NODE_MAX_ZOOM = 2;

// Keeps neighbors clear of the search field, buttons and legend
const SELECTED_NODE_FIT_MARGIN = 72;

const FOLLOW_ROAM = "follow-selected-node";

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

  private _selectAnimationFrame?: number;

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
        this._physicsEnabled ?? false,
        this._reducedMotion,
        this._showLabels,
        isMobile,
        hasHighlightedNodes,
        this.selectedNode,
        this._nodePositions,
        this._pinnedNodes,
        this._fewVisibleNodes()
      )}
      .options=${this._createOptions(this.data?.categories)}
      height="100%"
      .extraComponents=${[GraphChart]}
      @chart-setup=${this._handleChartSetup}
    >
      <slot name="search" slot="search"></slot>
      <slot name="button" slot="button"></slot>
      <ha-icon-button
        slot="button"
        class=${this._physicsEnabled ? "active" : "inactive"}
        .ariaPressed=${this._physicsEnabled ? "true" : "false"}
        .path=${mdiGoogleCirclesGroup}
        @click=${this._togglePhysics}
        label=${this._localize("ui.panel.config.common.graph.toggle_physics")}
      ></ha-icon-button>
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
    (categories?: NetworkData["categories"]): HaECOption => ({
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
    if (changedProperties.has("selectedNode")) {
      this._moveToSelectedNode();
    }
  }

  private _moveToSelectedNode() {
    this._followSelectedNode = !!this.selectedNode;
    this._stopSelectAnimation();
    // Without a chart yet there is no view to glide from
    if (this.selectedNode && this._baseChart?.chart && !this._reducedMotion) {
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
      nodePositions: Record<string, { x: number; y: number }> = {},
      pinnedNodes: string[] = [],
      fewVisibleNodes = true
    ) => ({
      id: "network",
      type: "graph",
      layout: physicsEnabled ? "force" : "none",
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
        focus: hasHighlightedNodes ? "self" : isMobile ? "none" : "adjacency",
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
        nodePositions,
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

  private _handleChartSetup() {
    const chart = this._baseChart?.chart;
    chart?.on("mousedown", this._handleNodeMouseDown);
    chart?.getZr().on("dragstart", this._handleDragStart);
    chart?.getZr().on("drag", this._handleDrag);
    chart?.getZr().on("dragend", this._handleDragEnd);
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
  }

  private _handleLegendChange = (params: unknown) => {
    const fewVisibleNodes = this._fewVisibleNodes();
    this._setHiddenCategories(
      (params as { selected: Record<string, boolean> }).selected
    );
    if (this._fewVisibleNodes() !== fewVisibleNodes) {
      // The new series option lays out again from where the nodes are now
      this._saveNodePositions();
      this.requestUpdate();
    }
  };

  private _setHiddenCategories(selected: Record<string, boolean>) {
    this._hiddenCategories = Object.keys(selected).filter(
      (name) => !selected[name]
    );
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
    // A click also ends a drag, which releases a pinned node in ECharts
    if (!id || (!moved && !this._pinnedNodes.includes(id))) {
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

  private _centerOnSelectedNode = () => {
    const chart = this._followedChart;
    // While the view moves to a new node, the animation follows it
    if (!chart || this._selectAnimationFrame !== undefined) {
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

  // The roam that centers the selected node, zoomed so its neighbors stay in
  // view, or undefined when it is centered already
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
    const zoom = series.coordinateSystem.getRoamTransform()[0];
    const centerX = chart.getWidth() / 2;
    const centerY = chart.getHeight() / 2;
    // Zoom so the neighbors stay in view
    const fitX = Math.max(centerX - SELECTED_NODE_FIT_MARGIN, centerX / 2);
    const fitY = Math.max(centerY - SELECTED_NODE_FIT_MARGIN, centerY / 2);
    let targetZoom = SELECTED_NODE_MAX_ZOOM;
    for (const edge of node.edges) {
      const neighbor: number[] | undefined = (
        edge.node1 === node ? edge.node2 : edge.node1
      ).getLayout();
      if (neighbor) {
        const [neighborX, neighborY] = toPixel(neighbor);
        targetZoom = Math.min(
          targetZoom,
          (zoom * fitX) / Math.abs(neighborX - x),
          (zoom * fitY) / Math.abs(neighborY - y)
        );
      }
    }
    const zoomChanged = Math.abs(zoom - targetZoom) >= 1e-3;
    if (
      !zoomChanged &&
      Math.abs(centerX - x) < 0.5 &&
      Math.abs(centerY - y) < 0.5
    ) {
      return undefined;
    }
    return {
      dx: centerX - x,
      dy: centerY - y,
      // Any zoom, even 1, rescales every node and edge
      zoom: zoomChanged ? targetZoom / zoom : undefined,
      originX: centerX,
      originY: centerY,
    };
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopSelectAnimation();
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
  }
}
