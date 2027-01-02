import { stripDiacritics } from "./strip-diacritics";

/**
 * Normalize text for search comparisons: accents are ignored and curly
 * quotes match their straight equivalents, so searching for "let's" finds
 * "Let’s Encrypt" and searching for "buro" finds "Büro".
 */
export const normalizeSearchText = (str: string): string =>
  stripDiacritics(str)
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"');
