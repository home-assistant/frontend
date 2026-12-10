import { describe, expect, it } from "vitest";
import { computeEntityUnitDisplay } from "../../../src/common/entity/compute_entity_unit_display";
import { computeFormatFunctions } from "../../../src/common/translations/entity-state";
import type { LocalizeFunc } from "../../../src/common/translations/localize";
import type { FrontendLocaleData } from "../../../src/data/translation";
import {
  DateFormat,
  FirstWeekday,
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../../../src/data/translation";
import { demoConfig } from "../../../src/fake_data/demo_config";
import { mockStateObj } from "./context/context-mock";

const locale: FrontendLocaleData = {
  language: "en",
  number_format: NumberFormat.language,
  time_format: TimeFormat.language,
  date_format: DateFormat.language,
  first_weekday: FirstWeekday.language,
  time_zone: TimeZone.local,
};

const durationSensor = (unit: string) =>
  mockStateObj({
    entity_id: "sensor.duration",
    state: "23",
    attributes: { device_class: "duration", unit_of_measurement: unit },
  });

const formatters = () =>
  computeFormatFunctions(
    (() => "") as LocalizeFunc,
    locale,
    demoConfig,
    {},
    {},
    {},
    {}
  );

describe("computeEntityUnitDisplay", () => {
  it.each(["s", "ms"])("shows the unit of a duration in %s", async (unit) => {
    expect(
      computeEntityUnitDisplay(await formatters(), durationSensor(unit), {
        entity: "sensor.duration",
      })
    ).toBe(unit);
  });

  it("shows a custom unit for a duration in s", async () => {
    expect(
      computeEntityUnitDisplay(await formatters(), durationSensor("s"), {
        entity: "sensor.duration",
        unit: "sec",
      })
    ).toBe("sec");
  });

  it.each(["min", "h", "d"])(
    "shows no unit for a duration in %s, which is formatted with its units",
    async (unit) => {
      expect(
        computeEntityUnitDisplay(await formatters(), durationSensor(unit), {
          entity: "sensor.duration",
        })
      ).toBe("");
      expect(
        computeEntityUnitDisplay(await formatters(), durationSensor(unit), {
          entity: "sensor.duration",
          unit: "hours",
        })
      ).toBe("");
    }
  );
});
