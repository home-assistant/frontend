import { formatNumberWithUnit } from "../common/number/format_number";
import type { FrontendLocaleData } from "./translation";
import type { CallWS, HomeAssistant } from "../types";

export const DOMAIN = "radio_frequency";

export interface RadioFrequencyEntity {
  entity_id: string;
  device_id: string | null;
  config_entry_id: string | null;
  supported_frequency_ranges: [number, number][];
  supported_modulations: string[];
}

export type RadioFrequencyDeviceType = "transmitter" | "receiver";

export interface RadioFrequencyDevice extends RadioFrequencyEntity {
  type: RadioFrequencyDeviceType;
}

interface RadioFrequencyEntityList {
  transmitters: RadioFrequencyEntity[];
  receivers: RadioFrequencyEntity[];
}

export const fetchRadioFrequencyDevices = async (
  hass: Pick<HomeAssistant, "callWS">
): Promise<RadioFrequencyDevice[]> => {
  const { transmitters, receivers } =
    await hass.callWS<RadioFrequencyEntityList>({
      type: "radio_frequency/list",
    });
  return [
    ...transmitters.map<RadioFrequencyDevice>((entity) => ({
      ...entity,
      type: "transmitter",
    })),
    ...receivers.map<RadioFrequencyDevice>((entity) => ({
      ...entity,
      type: "receiver",
    })),
  ];
};

/** A config entry that uses radio frequency entities, like a fan it controls. */
export interface RadioFrequencyConsumer {
  config_entry_id: string;
  entity_ids: string[];
}

export const fetchRadioFrequencyConsumers = (hass: { callWS: CallWS }) =>
  hass.callWS<{ consumers: RadioFrequencyConsumer[] }>({
    type: "radio_frequency/list_consumers",
  });

const FREQUENCY_UNITS: [number, string][] = [
  [1e9, "GHz"],
  [1e6, "MHz"],
  [1e3, "kHz"],
  [1, "Hz"],
];

// Format a frequency in hertz using the largest unit that keeps the value >= 1.
export const formatFrequency = (
  hz: number,
  locale: FrontendLocaleData
): string => {
  const [divisor, unit] = FREQUENCY_UNITS.find(
    ([threshold]) => Math.abs(hz) >= threshold
  ) ?? [1, "Hz"];
  return formatNumberWithUnit(hz / divisor, unit, locale, {
    maximumFractionDigits: 3,
  });
};

// Format a single [min, max] range; collapses to a single value when min === max.
export const formatFrequencyRange = (
  range: readonly [number, number],
  locale: FrontendLocaleData
): string => {
  const [min, max] = range;
  return min === max
    ? formatFrequency(min, locale)
    : `${formatFrequency(min, locale)} – ${formatFrequency(max, locale)}`;
};

// Format a list of frequency ranges into a human-readable, comma-separated string.
export const formatFrequencyRanges = (
  ranges: readonly (readonly [number, number])[],
  locale: FrontendLocaleData
): string =>
  ranges.map((range) => formatFrequencyRange(range, locale)).join(", ");
