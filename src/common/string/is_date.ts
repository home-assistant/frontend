import checkValidDate from "../datetime/check_valid_date";

// https://regex101.com/r/kc5C14/2
const regExpString = "^\\d{4}-(0[1-9]|1[0-2])-([12]\\d|0[1-9]|3[01])";

const regExp = new RegExp(regExpString + "$");
// 2nd expression without the "end of string" enforced, so it can be used
// to just verify the start of a string and then based on that result e.g.
// check for a full timestamp string efficiently.
const regExpNoStringEnd = new RegExp(regExpString);

const regExpDateOrDateTime = new RegExp(
  regExpString + "(T\\d{2}:\\d{2}(:\\d{2}(\\.\\d+)?)?(Z|[+-]\\d{2}:\\d{2})?)?$"
);

export const isDate = (input: string, allowCharsAfterDate = false): boolean =>
  allowCharsAfterDate ? regExpNoStringEnd.test(input) : regExp.test(input);

/**
 * Whether the input is a date, or a date and time with optional seconds and
 * offset, such as 2026-12-20 or 2026-12-20T15:00:00+01:00, and names a day
 * that exists.
 */
export const isDateOrDateTime = (input: string): boolean => {
  if (!regExpDateOrDateTime.test(input) || !checkValidDate(new Date(input))) {
    return false;
  }
  // Date rolls a day past the end of the month over, such as 2026-02-30.
  const date = input.slice(0, 10);
  return new Date(`${date}T00:00:00Z`).toISOString().startsWith(date);
};
