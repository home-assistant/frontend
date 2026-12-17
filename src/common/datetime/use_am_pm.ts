import memoizeOne from "memoize-one";
import type { FrontendLocaleData } from "../../data/translation";
import { TimeFormat } from "../../data/translation";

export const useAmPm = memoizeOne((locale: FrontendLocaleData): boolean => {
  if (
    locale.time_format === TimeFormat.language ||
    locale.time_format === TimeFormat.system
  ) {
    const testLanguage =
      locale.time_format === TimeFormat.language ? locale.language : undefined;
    return !!new Intl.DateTimeFormat(testLanguage, {
      hour: "numeric",
    }).resolvedOptions().hour12;
  }

  return locale.time_format === TimeFormat.am_pm;
});
