import { describe, expect, it, vi } from "vitest";

import {
  fetchRadioFrequencyDevices,
  formatFrequency,
  formatFrequencyRange,
  formatFrequencyRanges,
  type RadioFrequencyEntity,
} from "../../src/data/radio_frequency";
import {
  DateFormat,
  FirstWeekday,
  type FrontendLocaleData,
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../../src/data/translation";

const locale: FrontendLocaleData = {
  language: "en",
  number_format: NumberFormat.language,
  time_format: TimeFormat.language,
  date_format: DateFormat.language,
  time_zone: TimeZone.local,
  first_weekday: FirstWeekday.language,
};

describe("formatFrequency", () => {
  it("picks the largest unit that keeps the value >= 1", () => {
    expect(formatFrequency(50, locale)).toBe("50\u00A0Hz");
    expect(formatFrequency(2400, locale)).toBe("2.4\u00A0kHz");
    expect(formatFrequency(433_920_000, locale)).toBe("433.92\u00A0MHz");
    expect(formatFrequency(2_400_000_000, locale)).toBe("2.4\u00A0GHz");
  });

  it("rounds to at most three fractional digits", () => {
    expect(formatFrequency(868_300_000, locale)).toBe("868.3\u00A0MHz");
    expect(formatFrequency(123_456_789, locale)).toBe("123.457\u00A0MHz");
  });
});

describe("formatFrequencyRange", () => {
  it("collapses a range to a single value when min equals max", () => {
    expect(formatFrequencyRange([433_920_000, 433_920_000], locale)).toBe(
      "433.92\u00A0MHz"
    );
  });

  it("formats a range with both bounds", () => {
    expect(formatFrequencyRange([863_000_000, 870_000_000], locale)).toBe(
      "863\u00A0MHz – 870\u00A0MHz"
    );
  });
});

describe("formatFrequencyRanges", () => {
  it("joins multiple ranges with commas", () => {
    expect(
      formatFrequencyRanges(
        [
          [433_920_000, 433_920_000],
          [868_000_000, 870_000_000],
        ],
        locale
      )
    ).toBe("433.92\u00A0MHz, 868\u00A0MHz – 870\u00A0MHz");
  });

  it("returns an empty string for no ranges", () => {
    expect(formatFrequencyRanges([], locale)).toBe("");
  });
});

describe("fetchRadioFrequencyDevices", () => {
  const transmitter: RadioFrequencyEntity = {
    entity_id: "radio_frequency.bridge_transmitter",
    device_id: "bridge",
    config_entry_id: "entry",
    supported_frequency_ranges: [[387000000, 464000000]],
    supported_modulations: ["OOK"],
  };
  const receiver: RadioFrequencyEntity = {
    ...transmitter,
    entity_id: "radio_frequency.bridge_receiver",
    supported_frequency_ranges: [[433820000, 434020000]],
  };

  const txDevice = { ...transmitter, type: "transmitter" };
  const rxDevice = { ...receiver, type: "receiver" };

  it.each([
    {
      name: "transmitters only",
      response: { transmitters: [transmitter], receivers: [] },
      expected: [txDevice],
    },
    {
      name: "receivers only",
      response: { transmitters: [], receivers: [receiver] },
      expected: [rxDevice],
    },
    {
      name: "both types on the same physical device",
      response: { transmitters: [transmitter], receivers: [receiver] },
      expected: [txDevice, rxDevice],
    },
    {
      name: "no entities",
      response: { transmitters: [], receivers: [] },
      expected: [],
    },
  ])("handles $name", async ({ response, expected }) => {
    const callWS = vi.fn().mockResolvedValue(response);

    expect(await fetchRadioFrequencyDevices({ callWS })).toEqual(expected);
    expect(callWS).toHaveBeenCalledWith({ type: "radio_frequency/list" });
  });
});
