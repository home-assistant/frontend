// Character ranges for Hebrew and Arabic
const rtlRange = "\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC";
// Character ranges for ASCII and Latin characters, explicit LTR marks, etc.
const ltrRange =
  "A-Za-z\u00C0-\u00D6\u00D8-\u00F6" +
  "\u00F8-\u02B8\u0300-\u0590\u0800-\u1FFF\u200E\u2C00-\uFB1C" +
  "\uFE00-\uFE6F\uFEFD-\uFFFF";

/* eslint-disable no-misleading-character-class */
const rtl = new RegExp(`^[^${ltrRange}]*[${rtlRange}]`);
const ltr = new RegExp(`^[^${rtlRange}]*[${ltrRange}]`);
/* eslint-enable no-misleading-character-class */

/**
 * An initial RTL word takes precedence. Otherwise count directional words,
 * favoring LTR on ties.
 *
 * @param {string} value
 * @returns {'rtl'|'ltr'|'neutral'}
 */
export function estimateDirection(value: string) {
  const source = String(value || "").replace(
    /[\u0660-\u0669\u06F0-\u06F9]/g,
    ""
  );
  let rtlCount = 0;
  let ltrCount = 0;

  for (const word of source.split(/\s+/)) {
    if (rtl.test(word)) {
      if (ltrCount === 0) {
        return "rtl";
      }
      rtlCount++;
    } else if (ltr.test(word)) {
      ltrCount++;
    }
  }

  if (!rtlCount && !ltrCount) {
    return "neutral";
  }

  return rtlCount > ltrCount ? "rtl" : "ltr";
}
