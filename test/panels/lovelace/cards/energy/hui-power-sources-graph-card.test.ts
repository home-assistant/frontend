import { endOfToday, startOfDay, startOfToday, subDays } from "date-fns";
import type { LineSeriesOption } from "echarts/charts";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../../../../src/panels/lovelace/cards/energy/hui-power-sources-graph-card";
import type { HuiPowerSourcesGraphCard } from "../../../../../src/panels/lovelace/cards/energy/hui-power-sources-graph-card";
import type { EnergyData } from "../../../../../src/data/energy";
import type { EnergyCollectionControllerOptions } from "../../../../../src/data/energy-collection-controller";
import type {
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../../../src/types";
import { createMockComputedStyle } from "../../../../fixtures/computed-style";
import {
  generateEnergyData,
  generateEnergyPreferences,
} from "../../../../fixtures/energy";
import {
  createMockEntityState,
  createMockHass,
} from "../../../../fixtures/hass";

const { captureOnData } = vi.hoisted(() => ({
  captureOnData: {
    cb: undefined as EnergyCollectionControllerOptions["onData"] | undefined,
  },
}));

function MockEnergyCollectionController(
  _host: unknown,
  options: EnergyCollectionControllerOptions
) {
  captureOnData.cb = options.onData;
}

vi.mock("../../../../../src/data/energy-collection-controller", () => ({
  EnergyCollectionController: MockEnergyCollectionController,
}));

vi.mock("../../../../../src/components/chart/ha-chart-base", () => ({}));

const GRID_POWER_ID = "sensor.grid_power";

const computedStyles = createMockComputedStyle({
  "--energy-grid-consumption-color": "#488fc2",
  "--primary-text-color": "#212121",
  "--secondary-text-color": "#727272",
});

interface CardTestInternals {
  _i18n: HomeAssistantInternationalization;
  _formatters: HomeAssistantFormatters;
  _ui: Pick<HomeAssistantUI, "themes">;
  _states: ReturnType<typeof createMockHass>["states"];
  _chartData: LineSeriesOption[];
}

const makeEnergyData = (start: Date, end: Date | undefined): EnergyData => {
  const prefs = generateEnergyPreferences({ grid: true });
  const grid = prefs.energy_sources[0];
  if (grid.type === "grid") {
    grid.stat_rate = GRID_POWER_ID;
  }
  const base = generateEnergyData(1, { days: 1, period: "hour", prefs });
  const bucketStart = start.getTime();
  return {
    ...base,
    prefs,
    start,
    end,
    stats: {
      [GRID_POWER_ID]: [
        {
          start: bucketStart,
          end: bucketStart + 60 * 60 * 1000,
          mean: 1,
        },
      ],
    },
  };
};

const setupCard = (): CardTestInternals => {
  vi.spyOn(window, "getComputedStyle").mockReturnValue(computedStyles);
  const hass = createMockHass({
    [GRID_POWER_ID]: createMockEntityState(GRID_POWER_ID, "1500", {
      unit_of_measurement: "W",
    }),
  });
  const card = document.createElement(
    "hui-power-sources-graph-card"
  ) as HuiPowerSourcesGraphCard;
  card.setConfig({ type: "power-sources-graph" });
  Object.assign(card, {
    _i18n: hass,
    _formatters: hass,
    _ui: {
      themes: {
        default_theme: "default",
        themes: {},
        theme: "",
        darkMode: false,
      },
    },
    _states: hass.states,
  });
  document.body.appendChild(card);
  return card as unknown as CardTestInternals;
};

afterEach(() => {
  document.body.replaceChildren();
  captureOnData.cb = undefined;
  vi.restoreAllMocks();
});

describe("hui-power-sources-graph-card period range handling", () => {
  it("skips the current-state 'now' point on initial load of a multi-day period", async () => {
    const card = setupCard();
    const todayStart = startOfToday();
    const multiDayStart = startOfDay(subDays(todayStart, 6));

    await captureOnData.cb!(makeEnergyData(multiDayStart, endOfToday()));

    const gridSeries = card._chartData.find((series) => series.id === "grid");
    expect(gridSeries?.data).toEqual([
      { value: [multiDayStart.getTime() + 30 * 60 * 1000, 1] },
    ]);
  });

  it("appends 'now' only when showing today and skips it after switching to a long period", async () => {
    const card = setupCard();
    const todayStart = startOfToday();
    const weekStart = startOfDay(subDays(todayStart, 6));

    await captureOnData.cb!(makeEnergyData(todayStart, endOfToday()));
    const todayGridSeries = card._chartData.find(
      (series) => series.id === "grid"
    );
    expect(todayGridSeries?.data).toHaveLength(2);

    await captureOnData.cb!(makeEnergyData(weekStart, endOfToday()));
    const weekGridSeries = card._chartData.find(
      (series) => series.id === "grid"
    );
    expect(weekGridSeries?.data).toEqual([
      { value: [weekStart.getTime() + 30 * 60 * 1000, 1] },
    ]);
  });
});
