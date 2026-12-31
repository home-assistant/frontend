import { afterEach, describe, expect, it } from "vitest";
import type { EChartsType } from "echarts/core";
import { init, use } from "echarts/core";
import { GraphChart } from "echarts/charts";
import { SVGRenderer } from "echarts/renderers";

use([GraphChart, SVGRenderer]);

/**
 * Protects the change to Line.updateLayout in patches/echarts@6.1.0.patch.
 * Without it, moving the nodes of a graph while its lines fade back in leaves
 * the lines faded, and each drag fades them more.
 */
describe("ECharts line layout patch", () => {
  let chart: EChartsType;

  afterEach(() => chart.dispose());

  it("keeps a fade running when the line moves", () => {
    chart = init(null, null, {
      renderer: "svg",
      ssr: true,
      width: 400,
      height: 400,
    });
    chart.setOption({
      series: {
        type: "graph",
        data: [
          { id: "a", x: 0, y: 0 },
          { id: "b", x: 100, y: 100 },
        ],
        links: [{ source: "a", target: "b" }],
      },
    });
    const edges = (chart as any).getModel().getSeriesByIndex(0).getEdgeData();
    const edge = edges.getItemGraphicEl(0);
    const line = edge.childOfName("line");
    line.stopAnimation();
    line.animateTo({ style: { opacity: 1 } }, { duration: 200 });

    edges.setItemLayout(0, [
      [10, 20],
      [30, 40],
    ]);
    edge.updateLayout(edges, 0);

    expect(line.animators).toHaveLength(1);
    expect(line.shape).toMatchObject({ x1: 10, y1: 20, x2: 30, y2: 40 });
  });
});
