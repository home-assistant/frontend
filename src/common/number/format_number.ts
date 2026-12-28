import type {
  HassEntityState,
  HassEntityStateAttributeBase,
} from "home-assistant-js-websocket";
import type { EntityRegistryDisplayEntry } from "../../data/entity/entity_registry";
import type { FrontendLocaleData } from "../../data/translation";
import { NumberFormat } from "../../data/translation";
import { getLocaleDataVersion } from "../../resources/polyfills/locale-data-polyfill";
import { blankBeforeUnit } from "../translations/blank_before_unit";

/**
 * Returns true if the entity is considered numeric based on the attributes it has
 * @param stateObj The entity state object
 */
export const isNumericState = (stateObj: HassEntityState): boolean =>
  isNumericFromAttributes(stateObj.attributes);

export const isNumericFromAttributes = (
  attributes: HassEntityStateAttributeBase
): boolean => !!attributes.unit_of_measurement || !!attributes.state_class;

export const numberFormatToLocale = (
  localeOptions: FrontendLocaleData
): string | string[] | undefined => {
  switch (localeOptions.number_format) {
    case NumberFormat.comma_decimal:
      return ["en-US", "en"]; // Use United States with fallback to English formatting 1,234,567.89
    case NumberFormat.decimal_comma:
      return ["de", "es", "it"]; // Use German with fallback to Spanish then Italian formatting 1.234.567,89
    case NumberFormat.space_comma:
      return ["fr", "sv", "cs"]; // Use French with fallback to Swedish and Czech formatting 1 234 567,89
    case NumberFormat.quote_decimal:
      return ["de-CH"]; // Use German (Switzerland) formatting 1'234'567.89
    case NumberFormat.system:
      return undefined;
    default:
      return localeOptions.language;
  }
};

// Constructing an Intl.NumberFormat is comparatively expensive, and these
// formatters are created on every numeric state render. The number of distinct
// (locale, options) combinations is small and bounded in practice, so cache the
// instances instead of rebuilding them on every call.
const numberFormatCache = new Map<string, Intl.NumberFormat>();
let numberFormatCacheVersion = getLocaleDataVersion();

const getNumberFormatter = (
  locale: string | string[] | undefined,
  options: Intl.NumberFormatOptions
): Intl.NumberFormat => {
  // The Intl polyfill falls back to another locale while the data for the
  // requested one is still loading, e.g. right after a language change.
  // Start over when locale data is added, so the cache doesn't keep those.
  const version = getLocaleDataVersion();
  if (version !== numberFormatCacheVersion) {
    numberFormatCache.clear();
    numberFormatCacheVersion = version;
  }
  const key = JSON.stringify([locale, options]);
  let formatter = numberFormatCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, options);
    numberFormatCache.set(key, formatter);
  }
  return formatter;
};

/**
 * Formats a value to parts, without the minus sign Intl keeps when a negative
 * value rounds to zero (-0.4 with no fraction digits gives "-0", not "0").
 * `signDisplay: "negative"` would do the same, but throws in older browsers.
 */
const formatToParts = (
  formatter: Intl.NumberFormat,
  value: number
): Intl.NumberFormatPart[] =>
  formatter.formatToParts(
    value <= 0 && formatter.format(-value) === formatter.format(0) ? 0 : value
  );

/**
 * Formats a number based on the user's preference with thousands separator(s) and decimal character for better legibility.
 *
 * @param num The number to format
 * @param localeOptions The user-selected language and formatting, from `hass.locale`
 * @param options Intl.NumberFormatOptions to use
 */
export const formatNumber = (
  num: string | number,
  localeOptions?: FrontendLocaleData,
  options?: Intl.NumberFormatOptions
): string =>
  formatNumberToParts(num, localeOptions, options)
    .map((part) => part.value)
    .join("");

/**
 * Formats a number like `formatNumber` and appends the unit, separated by the spacing the unit and locale expect.
 *
 * @param num The number to format
 * @param unit The unit to append, nothing is appended when empty
 * @param localeOptions The user-selected language and formatting, from `hass.locale`
 * @param options Intl.NumberFormatOptions to use
 */
export const formatNumberWithUnit = (
  num: string | number,
  unit: string | null | undefined,
  localeOptions?: FrontendLocaleData,
  options?: Intl.NumberFormatOptions
): string => {
  const formatted = formatNumber(num, localeOptions, options);
  if (!unit) {
    return formatted;
  }
  return `${formatted}${blankBeforeUnit(unit, localeOptions)}${unit}`;
};

/**
 * Returns an array of objects containing the formatted number in parts
 * Similar to Intl.NumberFormat.prototype.formatToParts()
 *
 * Input params - same as for formatNumber()
 */
export const formatNumberToParts = (
  num: string | number,
  localeOptions?: FrontendLocaleData,
  options?: Intl.NumberFormatOptions
): any[] => {
  const locale = localeOptions
    ? numberFormatToLocale(localeOptions)
    : undefined;

  if (
    localeOptions?.number_format !== NumberFormat.none &&
    !Number.isNaN(Number(num))
  ) {
    return formatToParts(
      getNumberFormatter(locale, getDefaultFormatOptions(num, options)),
      Number(num)
    );
  }

  if (
    !Number.isNaN(Number(num)) &&
    num !== "" &&
    localeOptions?.number_format === NumberFormat.none
  ) {
    // If NumberFormat is none, use en-US format without grouping.
    return formatToParts(
      getNumberFormatter(
        "en-US",
        getDefaultFormatOptions(num, {
          ...options,
          useGrouping: false,
        })
      ),
      Number(num)
    );
  }

  return [{ type: "literal", value: num }];
};

/**
 * Checks if the current entity state should be formatted as an integer based on the `state` and `step` attribute and returns the appropriate `Intl.NumberFormatOptions` object with `maximumFractionDigits` set
 * @param entityState The state object of the entity
 * @returns An `Intl.NumberFormatOptions` object with `maximumFractionDigits` set to 0, or `undefined`
 */
export const getNumberFormatOptions = (
  entityState?: HassEntityState,
  entity?: EntityRegistryDisplayEntry
): Intl.NumberFormatOptions | undefined => {
  const precision = entity?.display_precision;
  if (precision != null) {
    return {
      maximumFractionDigits: precision,
      minimumFractionDigits: precision,
    };
  }
  if (
    Number.isInteger(Number(entityState?.attributes?.step)) &&
    Number.isInteger(Number(entityState?.state))
  ) {
    return { maximumFractionDigits: 0 };
  }
  return undefined;
};

// Intl.NumberFormat throws a RangeError for more fraction digits than this.
const MAX_FRACTION_DIGITS = 100;

/**
 * Generates default options for Intl.NumberFormat
 * @param num The number to be formatted
 * @param options The Intl.NumberFormatOptions that should be included in the returned options
 */
export const getDefaultFormatOptions = (
  num: string | number,
  options?: Intl.NumberFormatOptions
): Intl.NumberFormatOptions => {
  const defaultOptions: Intl.NumberFormatOptions = {
    maximumFractionDigits: 2,
    ...options,
  };

  if (typeof num !== "string") {
    return defaultOptions;
  }

  // Keep decimal trailing zeros if they are present in a string numeric value
  if (
    !options ||
    (options.minimumFractionDigits === undefined &&
      options.maximumFractionDigits === undefined)
  ) {
    const digits = Math.min(
      num.indexOf(".") > -1 ? num.split(".")[1].length : 0,
      MAX_FRACTION_DIGITS
    );
    defaultOptions.minimumFractionDigits = digits;
    defaultOptions.maximumFractionDigits = digits;
  }

  return defaultOptions;
};
