import { describe, expect, it } from "vitest";
import {
  shouldPolyfillNumberFormat,
  shouldPolyfillPluralRules,
} from "../../../src/resources/polyfills/intl-should-polyfill";

// The PluralRules polyfill only has English data, so replacing a working
// native Intl.PluralRules drops plural forms like "few" and "many"
describe("Intl polyfill checks", () => {
  it("works", () => {
    for (const locale of ["en", "de", "ru", "pl", "ar"]) {
      expect(shouldPolyfillPluralRules(locale)).toBe(false);
      expect(shouldPolyfillNumberFormat(locale)).toBe(false);
    }
    expect(shouldPolyfillPluralRules("xx")).toBe(true);
    expect(shouldPolyfillNumberFormat("xx")).toBe(true);
  });
});
