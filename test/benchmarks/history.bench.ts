import { describe, test } from "vitest";
import { computeHistory } from "../../src/data/history";
import {
  generateMixedHistory,
  generateNumericSensorStates,
} from "../fixtures/history-states";
import { createMockHass } from "../fixtures/hass";
import type { HistoryStates } from "../../src/data/history";

const hass = createMockHass();
const historyParams = {
  states: hass.states,
  entities: hass.entities,
  config: hass.config,
  locale: hass.locale,
  localize: hass.localize,
  formatEntityName: hass.formatEntityName,
  rtl: false,
};

const medium = generateMixedHistory(1, "medium");
const large = generateMixedHistory(2, "large");
const singleDense: HistoryStates = {
  "sensor.power_meter": generateNumericSensorStates(3, { count: 100_000 }),
};
const manyEntities: HistoryStates = {};
for (let i = 0; i < 20; i++) {
  manyEntities[`sensor.power_${i}`] = generateNumericSensorStates(100 + i, {
    count: 5_000,
  });
}

describe("computeHistory", () => {
  test("mixed medium (10k states)", async ({ bench }) => {
    await bench("mixed medium (10k states)", () => {
      computeHistory(historyParams, medium, []);
    }).run();
  });

  test("mixed large (100k states)", async ({ bench }) => {
    await bench("mixed large (100k states)", () => {
      computeHistory(historyParams, large, []);
    }).run({ time: 1000, warmupIterations: 2 });
  });

  test("mixed large with splitDeviceClasses (100k states)", async ({
    bench,
  }) => {
    await bench("mixed large with splitDeviceClasses (100k states)", () => {
      computeHistory(historyParams, large, [], true);
    }).run({ time: 1000, warmupIterations: 2 });
  });

  test("single dense sensor (100k states)", async ({ bench }) => {
    await bench("single dense sensor (100k states)", () => {
      computeHistory(historyParams, singleDense, []);
    }).run({ time: 1000, warmupIterations: 2 });
  });

  test("many entities (20 x 5k states)", async ({ bench }) => {
    await bench("many entities (20 x 5k states)", () => {
      computeHistory(historyParams, manyEntities, []);
    }).run({ time: 1000, warmupIterations: 2 });
  });
});
