import type { HassConfig } from "home-assistant-js-websocket";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeStateDisplay,
  computeStateDisplayFromEntityAttributes,
  computeStateToParts,
} from "../../../src/common/entity/compute_state_display";
import { UNKNOWN } from "../../../src/data/entity/entity";
import type { EntityRegistryDisplayEntry } from "../../../src/data/entity/entity_registry";
import type { FrontendLocaleData } from "../../../src/data/translation";
import {
  DateFormat,
  FirstWeekday,
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../../../src/data/translation";
import { demoConfig } from "../../../src/fake_data/demo_config";

let localeData: FrontendLocaleData;

describe("computeStateDisplay", () => {
  // Mock Localize function for testing
  const localize = (message, ...args) =>
    message + (args.length ? ": " + args.join(",") : "");

  beforeEach(() => {
    localeData = {
      language: "en",
      number_format: NumberFormat.comma_decimal,
      time_format: TimeFormat.am_pm,
      date_format: DateFormat.language,
      time_zone: TimeZone.local,
      first_weekday: FirstWeekday.language,
    };
  });

  it("Localizes binary sensor defaults", () => {
    const stateObj: any = {
      entity_id: "binary_sensor.test",
      state: "off",
      attributes: {},
    };
    assert.strictEqual(
      computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
      "component.binary_sensor.entity_component._.state.off"
    );
  });

  it("Localizes binary sensor device class", () => {
    const stateObj: any = {
      entity_id: "binary_sensor.test",
      state: "off",
      attributes: {
        device_class: "moisture",
      },
    };
    assert.strictEqual(
      computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
      "component.binary_sensor.entity_component.moisture.state.off"
    );
  });

  it("Localizes binary sensor invalid device class", () => {
    const altLocalize = (message, ...args) => {
      if (message === "state.binary_sensor.invalid_device_class.off") {
        return "";
      }
      return localize(message, ...args);
    };
    const stateObj: any = {
      entity_id: "binary_sensor.test",
      state: "off",
      attributes: {
        device_class: "invalid_device_class",
      },
    };
    assert.strictEqual(
      computeStateDisplay(altLocalize, stateObj, localeData, demoConfig, {}),
      "component.binary_sensor.entity_component.invalid_device_class.state.off"
    );
  });

  it("Localizes sensor value with units", () => {
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "123",
      attributes: {
        unit_of_measurement: "m",
      },
    };
    assert.strictEqual(
      computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
      "123\u00A0m"
    );
  });

  it("Localizes a numeric sensor value with translated unit_of_measurement", () => {
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "1234",
      attributes: {
        state_class: "measurement",
      },
    };
    const entities: any = {
      "sensor.test": {
        translation_key: "custom_translation",
        platform: "custom_integration",
      },
    };
    assert.strictEqual(
      computeStateDisplay(localize, stateObj, localeData, demoConfig, entities),
      "1,234\u00A0component.custom_integration.entity.sensor.custom_translation.unit_of_measurement"
    );
  });

  it("Localizes and formats numeric sensor value with units", () => {
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "1234.5",
      attributes: {
        unit_of_measurement: "m",
      },
    };
    assert.strictEqual(
      computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
      "1,234.5\u00A0m"
    );
  });

  it("Localizes and formats numeric sensor value with state_class", () => {
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "1234.5",
      attributes: {
        state_class: "measurement",
      },
    };
    assert.strictEqual(
      computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
      "1,234.5"
    );
  });

  it("Localizes unknown sensor value with units", () => {
    const altLocalize = (message, ...args) => {
      if (message === "state.sensor.unknown") {
        return "";
      }
      return localize(message, ...args);
    };
    const stateObj: any = {
      entity_id: "sensor.test",
      state: UNKNOWN,
      attributes: {
        unit_of_measurement: "m",
      },
    };
    assert.strictEqual(
      computeStateDisplay(altLocalize, stateObj, localeData, demoConfig, {}),
      "state.default.unknown"
    );
  });

  it("Localizes unavailable sensor value with units", () => {
    const altLocalize = (message, ...args) => {
      if (message === "state.sensor.unavailable") {
        return "";
      }
      return localize(message, ...args);
    };
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "unavailable",
      attributes: {
        unit_of_measurement: "m",
      },
    };
    assert.strictEqual(
      computeStateDisplay(altLocalize, stateObj, localeData, demoConfig, {}),
      "state.default.unavailable"
    );
  });

  it("Localizes sensor value with component translation", () => {
    const altLocalize = (message, ...args) => {
      if (
        message !== "component.sensor.entity_component._.state.custom_state"
      ) {
        return "";
      }
      return localize(message, ...args);
    };
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "custom_state",
      attributes: {},
    };
    assert.strictEqual(
      computeStateDisplay(altLocalize, stateObj, localeData, demoConfig, {}),
      "component.sensor.entity_component._.state.custom_state"
    );
  });

  describe("Localizes a number entity value with translated unit_of_measurement", () => {
    const testDomain = (domain: string) => {
      const entity_id = `${domain}.test`;
      const stateObj: any = {
        entity_id: entity_id,
        state: "1234",
        attributes: {},
      };
      const entities: any = {
        [entity_id]: {
          translation_key: "custom_translation",
          platform: "custom_integration",
        },
      };
      assert.strictEqual(
        computeStateDisplay(
          localize,
          stateObj,
          localeData,
          demoConfig,
          entities
        ),
        `1,234\u00A0component.custom_integration.entity.${domain}.custom_translation.unit_of_measurement`
      );
    };
    it("Localizes counter domain", () => {
      testDomain("counter");
    });
    it("Localizes number domain", () => {
      testDomain("number");
    });
    it("Localizes input_number domain", () => {
      testDomain("input_number");
    });
  });

  describe("Localizes date sensor state", () => {
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "2017-11-18",
      attributes: { device_class: "date" },
    };

    it.each([
      [DateFormat.DMY, "18/11/2017"],
      [DateFormat.MDY, "11/18/2017"],
      [DateFormat.YMD, "2017/11/18"],
    ])("Uses the selected date format %s", (dateFormat, expected) => {
      localeData.date_format = dateFormat;
      assert.strictEqual(
        computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
        expected
      );
    });

    it("Uses the language's date format", () => {
      localeData.language = "de";
      assert.strictEqual(
        computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
        "18.11.2017"
      );
    });

    it("Does not shift the calendar date to the server timezone", () => {
      localeData.time_zone = TimeZone.server;
      assert.strictEqual(
        computeStateDisplay(
          localize,
          stateObj,
          localeData,
          {
            ...demoConfig,
            time_zone: "Pacific/Honolulu",
          },
          {}
        ),
        "11/18/2017"
      );
    });

    it("Formats an explicitly supplied state", () => {
      assert.strictEqual(
        computeStateDisplay(
          localize,
          stateObj,
          localeData,
          demoConfig,
          {},
          "2021-07-04"
        ),
        "7/4/2021"
      );
    });

    it.each(["unknown", "unavailable"])("Localizes %s", (state) => {
      assert.strictEqual(
        computeStateDisplay(
          localize,
          stateObj,
          localeData,
          demoConfig,
          {},
          state
        ),
        `state.default.${state}`
      );
    });

    it("Formats a leap day", () => {
      assert.strictEqual(
        computeStateDisplay(
          localize,
          stateObj,
          localeData,
          demoConfig,
          {},
          "2020-02-29"
        ),
        "2/29/2020"
      );
    });

    it.each(["", "not-a-date", "2017-99-99"])(
      "Returns an invalid date unchanged: %s",
      (state) => {
        assert.strictEqual(
          computeStateDisplay(
            localize,
            stateObj,
            localeData,
            demoConfig,
            {},
            state
          ),
          state
        );
      }
    );
  });

  describe.each([
    {
      domain: "sensor",
      attributes: { device_class: "date" },
      expected: "1/1/2024",
    },
    { domain: "date", attributes: {}, expected: "January 1, 2024" },
    {
      domain: "input_datetime",
      attributes: { has_date: true, has_time: false },
      expected: "January 1, 2024",
    },
  ])("Date-only states in $domain", ({ domain, attributes, expected }) => {
    it.each(["2021-02-29", "2024-04-31", "2024-01", "2024-001", "2024-W01-1"])(
      "Returns an invalid date state unchanged: %s",
      (state) => {
        assert.strictEqual(
          computeStateDisplayFromEntityAttributes(
            localize,
            localeData,
            demoConfig,
            undefined,
            `${domain}.test`,
            attributes,
            state
          ),
          state
        );
      }
    );

    it("Keeps the calendar day when the browser timezone is not recognized", async () => {
      const nativeTimeZone = globalThis.__haNativeTimeZone;
      const resolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
      const spy = vi
        .spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions")
        .mockImplementation(function (this: Intl.DateTimeFormat) {
          return { ...resolvedOptions.call(this), timeZone: "+00:00" };
        });
      globalThis.__haNativeTimeZone = "+00:00";
      vi.resetModules();
      try {
        const { computeStateDisplayFromEntityAttributes: displayDateState } =
          await import("../../../src/common/entity/compute_state_display");
        const { HAS_RESOLVED_IANA_TIME_ZONE } =
          await import("../../../src/common/datetime/resolve-time-zone");
        expect(HAS_RESOLVED_IANA_TIME_ZONE).toBe(false);
        assert.strictEqual(
          displayDateState(
            localize,
            localeData,
            { ...demoConfig, time_zone: "Pacific/Honolulu" },
            undefined,
            `${domain}.test`,
            attributes,
            "2024-01-01"
          ),
          expected
        );
      } finally {
        spy.mockRestore();
        globalThis.__haNativeTimeZone = nativeTimeZone;
        vi.resetModules();
      }
    });
  });

  describe("Localizes input_datetime with full date time", () => {
    const stateObj: any = {
      entity_id: "input_datetime.test",
      state: "2017-11-18 23:12:00",
      attributes: {
        has_date: true,
        has_time: true,
        year: 2017,
        month: 11,
        day: 18,
        hour: 23,
        minute: 12,
        second: 13,
      },
    };
    it("Uses am/pm time format", () => {
      assert.strictEqual(
        computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
        "November 18, 2017 at 11:12 PM"
      );
    });
    it("Uses 24h time format", () => {
      localeData.time_format = TimeFormat.twenty_four;
      assert.strictEqual(
        computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
        "November 18, 2017 at 23:12"
      );
    });
  });

  it.each(["date", "input_datetime"])("Localizes %s with date", (domain) => {
    const stateObj: any = {
      entity_id: `${domain}.test`,
      state: "2017-11-18",
      attributes: {
        has_date: true,
        has_time: false,
        year: 2017,
        month: 11,
        day: 18,
        hour: 23,
        minute: 12,
        second: 13,
      },
    };
    assert.strictEqual(
      computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
      "November 18, 2017"
    );
  });

  describe("Localizes input_datetime with time", () => {
    const stateObj: any = {
      entity_id: "input_datetime.test",
      state: "23:12:00",
      attributes: {
        has_date: false,
        has_time: true,
        year: 2017,
        month: 11,
        day: 18,
        hour: 23,
        minute: 12,
        second: 13,
      },
    };
    it("Uses am/pm time format", () => {
      localeData.time_format = TimeFormat.am_pm;
      assert.strictEqual(
        computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
        "11:12 PM"
      );
    });
    it("Uses 24h time format", () => {
      localeData.time_format = TimeFormat.twenty_four;
      assert.strictEqual(
        computeStateDisplay(localize, stateObj, localeData, demoConfig, {}),
        "23:12"
      );
    });
  });

  describe("Localizes input_datetime state parameter with full date time", () => {
    const stateObj: any = {
      entity_id: "input_datetime.test",
      state: "123",
      attributes: {
        has_date: true,
        has_time: true,
        year: 2021,
        month: 6,
        day: 13,
        hour: 15,
        minute: 26,
        second: 36,
      },
    };
    it("Uses am/pm time format", () => {
      assert.strictEqual(
        computeStateDisplay(
          localize,
          stateObj,
          localeData,
          demoConfig,
          {},
          "2021-07-04 15:40:03"
        ),
        "July 4, 2021 at 3:40 PM"
      );
    });
    it("Uses 24h time format", () => {
      localeData.time_format = TimeFormat.twenty_four;
      assert.strictEqual(
        computeStateDisplay(
          localize,
          stateObj,
          localeData,
          demoConfig,
          {},
          "2021-07-04 15:40:03"
        ),
        "July 4, 2021 at 15:40"
      );
    });
  });

  it("Localizes input_datetime state parameter with date", () => {
    const stateObj: any = {
      entity_id: "input_datetime.test",
      state: "123",
      attributes: {
        has_date: true,
        has_time: false,
        year: 2021,
        month: 6,
        day: 13,
        hour: 15,
        minute: 26,
        second: 36,
      },
    };
    assert.strictEqual(
      computeStateDisplay(
        localize,
        stateObj,
        localeData,
        demoConfig,
        {},
        "2021-07-04"
      ),
      "July 4, 2021"
    );
  });

  describe("Localizes input_datetime state parameter with time", () => {
    const stateObj: any = {
      entity_id: "input_datetime.test",
      state: "123",
      attributes: {
        has_date: false,
        has_time: true,
        year: 2021,
        month: 6,
        day: 13,
        hour: 15,
        minute: 26,
        second: 36,
      },
    };
    it("Uses am/pm time format", () => {
      localeData.time_format = TimeFormat.am_pm;
      assert.strictEqual(
        computeStateDisplay(
          localize,
          stateObj,
          localeData,
          demoConfig,
          {},
          "17:05:07"
        ),
        "5:05 PM"
      );
    });
    it("Uses 24h time format", () => {
      localeData.time_format = TimeFormat.twenty_four;
      assert.strictEqual(
        computeStateDisplay(
          localize,
          stateObj,
          localeData,
          demoConfig,
          {},
          "17:05:07"
        ),
        "17:05"
      );
    });
  });

  it("Localizes unavailable", () => {
    const altLocalize = (message, ...args) => {
      if (message === "state.sensor.unavailable") {
        return "";
      }
      return localize(message, ...args);
    };
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "unavailable",
      attributes: {},
    };
    assert.strictEqual(
      computeStateDisplay(altLocalize, stateObj, localeData, demoConfig, {}),
      "state.default.unavailable"
    );
  });

  it("Localizes custom state", () => {
    const altLocalize = () =>
      // No matches can be found
      "";
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "My Custom State",
      attributes: {},
    };
    assert.strictEqual(
      computeStateDisplay(altLocalize, stateObj, localeData, demoConfig, {}),
      "My Custom State"
    );
  });

  it("Localizes using translation key", () => {
    const stateObj: any = {
      entity_id: "sensor.test",
      state: "custom_state",
      attributes: {},
    };
    const entities: any = {
      "sensor.test": {
        translation_key: "custom_translation",
        platform: "custom_integration",
      },
    };
    assert.strictEqual(
      computeStateDisplay(localize, stateObj, localeData, demoConfig, entities),
      "component.custom_integration.entity.sensor.custom_translation.state.custom_state"
    );
  });
});

describe("computeStateDisplayFromEntityAttributes with numeric device classes", () => {
  it("Should format duration sensor", () => {
    const result = computeStateDisplayFromEntityAttributes(
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      (() => {}) as any,
      {
        language: "en",
      } as FrontendLocaleData,
      {} as HassConfig,
      {
        display_precision: 2,
      } as EntityRegistryDisplayEntry,
      "number.test",
      {
        device_class: "duration",
        unit_of_measurement: "min",
      },
      "12"
    );
    expect(result).toBe("12m");
  });
  it("Should format duration sensor with seconds", () => {
    const result = computeStateDisplayFromEntityAttributes(
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      (() => {}) as any,
      {
        language: "en",
      } as FrontendLocaleData,
      {} as HassConfig,
      undefined,
      "number.test",
      {
        device_class: "duration",
        unit_of_measurement: "s",
      },
      "12"
    );
    expect(result).toBe("12\u00A0s");
  });

  it("Should format monetary device_class", () => {
    const result = computeStateDisplayFromEntityAttributes(
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      (() => {}) as any,
      {
        language: "en",
      } as FrontendLocaleData,
      {} as HassConfig,
      undefined,
      "number.test",
      {
        device_class: "monetary",
        unit_of_measurement: "USD",
      },
      "12"
    );
    expect(result).toBe("$12.00");
  });

  it("Should format negative monetary device_class", () => {
    const result = computeStateDisplayFromEntityAttributes(
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      (() => {}) as any,
      {
        language: "en",
      } as FrontendLocaleData,
      {} as HassConfig,
      undefined,
      "number.test",
      {
        device_class: "monetary",
        unit_of_measurement: "USD",
      },
      "-12"
    );
    // Joined output matches native Intl formatting
    const expected = new Intl.NumberFormat("en", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
    }).format(-12);
    expect(result).toBe(expected);
  });

  it("Splits a negative monetary value into multiple value parts", () => {
    const parts = computeStateToParts(
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      (() => {}) as any,
      {
        entity_id: "sensor.balance",
        state: "-12.95",
        attributes: {
          device_class: "monetary",
          unit_of_measurement: "USD",
        },
      } as any,
      {
        language: "en",
      } as FrontendLocaleData,
      {} as HassConfig,
      {} as any
    );

    const valueParts = parts.filter((part) => part.type === "value");

    // The currency symbol splits the number, so the minus sign ends up in a
    // separate value part from the digits. Taking only the first value part
    // (as the gauge card did) would drop everything but the sign.
    expect(valueParts.length).toBeGreaterThan(1);
    expect(valueParts.map((part) => part.value).join("")).toBe("-12.95");
  });
});

describe("computeStateDisplayFromEntityAttributes datetime device calss", () => {
  it("Should format datetime sensor", () => {
    const result = computeStateDisplayFromEntityAttributes(
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      (() => {}) as any,
      {
        language: "en",
      } as FrontendLocaleData,
      {} as HassConfig,
      undefined,
      "button.test",
      {},
      "2020-01-01T12:00:00+00:00"
    );
    expect(result).toBe("January 1, 2020 at 12:00");
  });
});
