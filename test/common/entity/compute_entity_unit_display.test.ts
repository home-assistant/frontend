import type { HassEntityState } from "home-assistant-js-websocket";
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

const locale: FrontendLocaleData = {
  language: "en",
  number_format: NumberFormat.language,
  time_format: TimeFormat.language,
  date_format: DateFormat.language,
  first_weekday: FirstWeekday.language,
  time_zone: TimeZone.local,
};

const durationSensor = (unit: string): HassEntityState => ({
  entity_id: "sensor.duration",
  state: "23",
  attributes: { device_class: "duration", unit_of_measurement: unit },
  last_changed: "2026-12-10T00:00:00+00:00",
  last_updated: "2026-12-10T00:00:00+00:00",
  context: { id: "1", parent_id: null, user_id: null },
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

  it.each(["min", "h", "d"])(
    "shows no unit for a duration in %s, which is formatted with its units",
    async (unit) => {
      expect(
        computeEntityUnitDisplay(await formatters(), durationSensor(unit), {
          entity: "sensor.duration",
        })
      ).toBe("");
    }
  );
});
