import type {
  ReactiveController,
  ReactiveControllerHost,
} from "@lit/reactive-element/reactive-controller";
import type { EChartsType } from "echarts/core";
import type { HaChartBase } from "./ha-chart-base";
import { SELECTED_NODE_ANIMATION_DURATION } from "./network-graph-view";

// Fades along with the view moving to a selected node
const STYLE_FADE_DURATION = SELECTED_NODE_ANIMATION_DURATION;

export const FADED_STYLE_PROPERTIES = [
  "opacity",
  "fill",
  "stroke",
  "lineWidth",
] as const;

export type FadedStyle = Partial<
  Record<(typeof FADED_STYLE_PROPERTIES)[number], unknown>
>;

export interface StyleFade {
  from: FadedStyle;
  to: FadedStyle;
  // The style to set when the fade is done
  final?: FadedStyle;
}

type Displayable = ReturnType<
  ReturnType<EChartsType["getZr"]>["storage"]["getDisplayList"]
>[number];

const isColor = (value: unknown): value is string =>
  typeof value === "string" && value !== "none" && value !== "transparent";

// ECharts gives a node without a border a stroke color too, with no width
const hasBorder = (style: FadedStyle) =>
  isColor(style.stroke) &&
  typeof style.lineWidth === "number" &&
  style.lineWidth > 0;

export const fadedStyle = (style: Record<string, unknown>): FadedStyle => ({
  opacity: style.opacity ?? 1,
  fill: style.fill,
  stroke: style.stroke,
  lineWidth: style.lineWidth ?? 0,
});

/**
 * The style properties that change and can be faded, or undefined when none
 * do.
 */
export const styleFade = (
  previous: FadedStyle,
  next: FadedStyle
): StyleFade | undefined => {
  const start = { ...previous };
  const end = { ...next };
  // A border that appears grows out of the fill, one that disappears keeps its
  // color while it thins out
  let final: FadedStyle | undefined;
  if (!hasBorder(start) && hasBorder(end)) {
    start.stroke = start.fill;
    // A border hidden by its color can have a width too
    start.lineWidth = 0;
  } else if (hasBorder(start) && !hasBorder(end)) {
    final = { stroke: end.stroke, lineWidth: end.lineWidth };
    end.stroke = start.stroke;
    end.lineWidth = 0;
  }
  const changed = FADED_STYLE_PROPERTIES.filter(
    (key) =>
      // Only colors can be animated, not gradients or patterns
      typeof start[key] === typeof end[key] &&
      typeof end[key] !== "object" &&
      start[key] !== end[key]
  );
  if (!changed.length) {
    return undefined;
  }
  const from: FadedStyle = Object.fromEntries(
    changed.map((key) => [key, start[key]])
  );
  if (final) {
    from.stroke = start.stroke;
  }
  return {
    from,
    to: Object.fromEntries(changed.map((key) => [key, end[key]])),
    final,
  };
};

export interface NetworkStyleFadeControllerConfig {
  chart: () => HaChartBase | undefined;
  // The data of the chart, a new object for every change
  data: () => unknown;
  enabled: () => boolean;
}

/**
 * Fades the colors, borders and opacity of the nodes and edges of a graph
 * when its data changes. ECharts applies a new style at once, so a node or edge
 * that fades in or out would flash.
 */
export class NetworkStyleFadeController implements ReactiveController {
  private _config: NetworkStyleFadeControllerConfig;

  private _data?: unknown;

  private _previousStyles?: Map<Displayable, FadedStyle>;

  constructor(
    host: ReactiveControllerHost,
    config: NetworkStyleFadeControllerConfig
  ) {
    this._config = config;
    host.addController(this);
  }

  public hostUpdate(): void {
    const data = this._config.data();
    if (data === this._data) {
      return;
    }
    this._data = data;
    if (this._config.enabled()) {
      this._previousStyles = this._getStyles();
    }
  }

  public hostUpdated(): void {
    const previous = this._previousStyles;
    if (!previous) {
      return;
    }
    this._previousStyles = undefined;
    const baseChart = this._config.chart();
    baseChart?.updateComplete.then(() =>
      this._animateStyleChanges(baseChart.chart, previous)
    );
  }

  public hostDisconnected(): void {
    this._previousStyles = undefined;
  }

  private _getStyles(): Map<Displayable, FadedStyle> | undefined {
    const chart = this._config.chart()?.chart;
    if (!chart || chart.isDisposed()) {
      return undefined;
    }
    return new Map(
      chart
        .getZr()
        .storage.getDisplayList(true)
        .map((el) => [el, fadedStyle(el.style as Record<string, unknown>)])
    );
  }

  // Elements that stay are reused, so they can be animated from their
  // previous style
  private _animateStyleChanges(
    chart: EChartsType | undefined,
    previous: Map<Displayable, FadedStyle>
  ) {
    if (!chart || chart.isDisposed()) {
      return;
    }
    for (const el of chart.getZr().storage.getDisplayList(true)) {
      const from = previous.get(el);
      const fade =
        from &&
        styleFade(from, fadedStyle(el.style as Record<string, unknown>));
      if (!fade) {
        continue;
      }
      el.setStyle(fade.from);
      el.animateTo(
        { style: fade.to },
        {
          duration: STYLE_FADE_DURATION,
          easing: "cubicInOut",
          done: fade.final ? () => el.setStyle(fade.final!) : undefined,
        }
      );
    }
  }
}
