import type { Themes } from "../../data/ws-themes";
import { getThemeVariables } from "../../data/ws-themes";
import { cssColorToHex } from "./hex";

const MAX_REFERENCE_DEPTH = 10;

// A `var()` reference, with an optional fallback without parentheses.
const CSS_VARIABLE_REGEX = /var\(\s*--([\w-]+)\s*(?:,[^()]*)?\)/g;

/**
 * Resolve a CSS color such as `var(--success-color)` against a theme that is
 * applied to a single element, such as a card's `theme`, for UI shown outside
 * that element, like an editor.
 *
 * Replaces each `var()` reference the theme defines in the current mode with
 * its value, also inside other values such as `rgb(var(--x))`, and follows
 * the references these values contain. Returns `color` unchanged when
 * there is no theme, the theme is `default` or unknown, or the theme does not
 * define the variable: the variable then follows the theme of the place where
 * the color is shown. A resolved opaque color is returned in hex.
 *
 * This is a preview, so it does not resolve everything the browser does. A
 * reference whose fallback contains parentheses, such as
 * `var(--x, rgb(0, 170, 0))`, is left as is, and so are the `rgb-*`
 * variables that `processTheme` generates from the theme's colors. Such a
 * reference then follows the theme of the place where the color is shown.
 */
export const resolveColorInTheme = (
  themes: Themes | undefined,
  themeName: string | undefined,
  color: string
): string => {
  const theme =
    themeName && themeName !== "default"
      ? themes?.themes[themeName]
      : undefined;
  if (!theme) {
    return color;
  }
  const variables = getThemeVariables(theme, themes!.darkMode);
  let resolved = color;
  // Bounded, so a theme whose references loop or grow can't hang the editor.
  for (let depth = 0; ; depth++) {
    const next = resolved.replace(CSS_VARIABLE_REGEX, (reference, name) => {
      const value = variables[name];
      return typeof value === "string" && value.trim()
        ? value.trim()
        : reference;
    });
    if (next === resolved) {
      break;
    }
    if (depth === MAX_REFERENCE_DEPTH) {
      return color;
    }
    resolved = next;
  }
  if (resolved === color) {
    return color;
  }
  // The card reads a name such as `red` as a CSS color, but color helpers
  // like renderColorBadge read it as a Home Assistant color, so give them
  // the color itself when it can be parsed.
  return cssColorToHex(resolved) ?? resolved;
};
