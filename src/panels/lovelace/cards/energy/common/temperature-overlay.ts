import type { LineSeriesOption } from "echarts/charts";
import type { HassEntities } from "home-assistant-js-websocket";
import { getGraphColorByIndex } from "../../../../../common/color/colors";
import { hex2rgb } from "../../../../../common/color/convert-color";
import { cssColorToHex, hexBlend } from "../../../../../common/color/hex";
import {
  getContrastedColorHex,
  rgbContrast,
} from "../../../../../common/color/rgb";
import type {
  EnergyData,
  TemperatureOverlayType,
} from "../../../../../data/energy";
import {
  getSuggestedPeriod,
  getTemperatureSensors,
} from "../../../../../data/energy";
import { getStatisticLabel } from "../../../../../data/recorder";
import type { HomeAssistant } from "../../../../../types";
import {
  computeStatMidpoint,
  getCompareTransform,
} from "./energy-chart-options";

const temperatureColor = (
  index: number,
  style: CSSStyleDeclaration
): string => {
  const color = getGraphColorByIndex(index + 3, style);
  const background =
    cssColorToHex(style.getPropertyValue("--ha-card-background")) ??
    cssColorToHex(style.getPropertyValue("--card-background-color")) ??
    "#ffffff";
  const backgroundRgb = hex2rgb(background);
  if (rgbContrast(hex2rgb(color), backgroundRgb) >= 3) {
    return color;
  }
  const target = getContrastedColorHex(background);
  for (let blend = 95; blend >= 0; blend -= 5) {
    const adjusted = hexBlend(color, target, blend);
    if (rgbContrast(hex2rgb(adjusted), backgroundRgb) >= 3) {
      return adjusted;
    }
  }
  throw new Error("Unable to find a contrasting temperature color");
};

export function temperatureOverlaySeries(
  energyData: EnergyData,
  states: HassEntities,
  formatEntityName: HomeAssistant["formatEntityName"],
  type: TemperatureOverlayType,
  computedStyles: CSSStyleDeclaration
): LineSeriesOption[] {
  const start = energyData.start;
  const period = getSuggestedPeriod(start, energyData.end);
  const transform = getCompareTransform(start, energyData.startCompare);
  const series: LineSeriesOption[] = [];

  getTemperatureSensors(energyData.prefs, type).forEach((sensor, index) => {
    const id = sensor.entity_id;
    const name =
      sensor.name ||
      getStatisticLabel(
        states,
        formatEntityName,
        id,
        energyData.statsMetadata[id]
      );
    for (const compare of [false, true]) {
      if (compare && !energyData.startCompare) {
        continue;
      }
      const stats = (
        compare
          ? energyData.temperatureStatsCompare
          : energyData.temperatureStats
      )?.[id];
      if (
        !stats?.length &&
        (compare || !energyData.temperatureStatsCompare?.[id]?.length)
      ) {
        continue;
      }
      const points: NonNullable<LineSeriesOption["data"]> = [];
      let previousEnd: number | undefined;
      for (const stat of stats ?? []) {
        if (previousEnd !== undefined && stat.start > previousEnd) {
          const gap = compare
            ? transform(new Date(previousEnd)).getTime()
            : previousEnd;
          points.push([gap, null]);
        }
        points.push([
          computeStatMidpoint(
            stat.start,
            stat.end,
            period,
            compare ? transform : undefined
          ),
          stat.mean ?? null,
          stat.start,
        ]);
        previousEnd = stat.end;
      }
      series.push({
        id: `${compare ? "compare-" : ""}temperature-${id}`,
        name,
        type: "line",
        yAxisIndex: 1,
        color: temperatureColor(index, computedStyles),
        lineStyle: { type: compare ? "dashed" : "solid" },
        showSymbol: true,
        symbolSize: 4,
        connectNulls: false,
        data: points,
      });
    }
  });
  return series;
}
