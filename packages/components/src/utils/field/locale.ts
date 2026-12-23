/**
 * The locale to format with: `locale`, else the language of the page, else
 * the browser's. Skips what `Intl` can't read.
 */
export const resolveLocale = (locale?: string): string | undefined =>
  [locale, document.documentElement.lang, navigator.language].find((tag) => {
    try {
      return Boolean(tag) && Intl.getCanonicalLocales(tag).length > 0;
    } catch (_err) {
      return false;
    }
  });
