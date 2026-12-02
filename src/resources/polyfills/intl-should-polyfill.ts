// Checks for the Intl.PluralRules and Intl.NumberFormat polyfills.
// Since @formatjs/intl-pluralrules 7.1 and @formatjs/intl-numberformat 10.1,
// their should-polyfill also requires formatting numeric strings such as
// "1.0" with trailingZeroDisplay: "stripToMinimum". Current browsers lack that,
// so they all got the polyfills. The PluralRules polyfill only has
// English data, so languages with more plural forms lost "few" and "many".
// Home Assistant only passes numbers, so these checks leave that feature out.

const supportsLocale = (
  supportedLocalesOf: (locales: string[]) => string[],
  locale: string
) => supportedLocalesOf([locale]).length === 1;

export const shouldPolyfillPluralRules = (locale: string): boolean => {
  try {
    return !(
      typeof Intl.PluralRules === "function" &&
      // Older engines ignore the fraction digits when choosing the category
      new Intl.PluralRules("en", { minimumFractionDigits: 2 }).select(1) !==
        "one" &&
      supportsLocale(Intl.PluralRules.supportedLocalesOf, locale)
    );
  } catch (_err) {
    return true;
  }
};

// Newer than the TypeScript lib this project targets
type NumberFormatMethods = Partial<
  Record<"formatRange" | "formatRangeToParts" | "formatToParts", unknown>
>;
type RoundingPriorityOptions = Intl.NumberFormatOptions & {
  roundingPriority?: "auto" | "morePrecision" | "lessPrecision";
};

export const shouldPolyfillNumberFormat = (locale: string): boolean => {
  try {
    const prototype: NumberFormatMethods = Intl.NumberFormat.prototype;
    const roundingPriority: RoundingPriorityOptions = {
      notation: "compact",
      minimumSignificantDigits: 3,
      maximumSignificantDigits: 3,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      roundingPriority: "morePrecision",
    };
    return !(
      typeof Intl.NumberFormat === "function" &&
      // ES2020: units and scientific notation
      new Intl.NumberFormat("en", {
        style: "unit",
        unit: "bit",
        unitDisplay: "long",
        notation: "scientific",
      }).format(10000) === "1E4 bits" &&
      // ES2023: rounding priority
      new Intl.NumberFormat("en", roundingPriority).format(100000000) ===
        "100.00M" &&
      typeof prototype.formatRange === "function" &&
      typeof prototype.formatRangeToParts === "function" &&
      typeof prototype.formatToParts === "function" &&
      // Old Node.js builds without full ICU only know English
      Intl.NumberFormat.supportedLocalesOf(["es"]).length === 1 &&
      supportsLocale(Intl.NumberFormat.supportedLocalesOf, locale)
    );
  } catch (_err) {
    return true;
  }
};
