import type { Decorator } from "@storybook/web-components-vite";
// Taken from the app until the Home Assistant theme is a package of its own,
// which the app and Storybook can then both import
/* eslint-disable import-x/no-relative-packages */
import { darkColorVariables } from "../../../src/resources/theme/color";
import { darkSemanticVariables } from "../../../src/resources/theme/semantic.globals";
import { themeStyles } from "../../../src/resources/theme/theme";
/* eslint-enable import-x/no-relative-packages */

// The same tokens the app puts on the page. On docs pages each example box
// gets them too, as the page itself follows Storybook's theme.
const style = document.createElement("style");
style.textContent = `${themeStyles}
  body,
  .docs-story {
    background-color: var(--ha-color-surface-default);
    color: var(--ha-color-text-primary);
    font-family: var(--ha-font-family-body);
  }
`;
document.head.append(style);

const darkVariables = { ...darkSemanticVariables, ...darkColorVariables };

// Dark mode works like in the app, which sets the dark values on <html>
export const withHomeAssistantTheme: Decorator = (story, context) => {
  const root = document.documentElement;
  const dark = context.globals.theme === "dark";
  for (const [name, value] of Object.entries(darkVariables)) {
    if (dark) {
      root.style.setProperty(`--${name}`, value);
    } else {
      root.style.removeProperty(`--${name}`);
    }
  }
  root.style.colorScheme = dark ? "dark" : "light";
  // Like setDirectionStyles in the app: the theme sets `direction: ltr` on
  // <html>, which wins over the dir attribute
  const rtl = context.globals.direction === "rtl";
  root.dir = rtl ? "rtl" : "ltr";
  root.style.direction = root.dir;
  root.style.setProperty("--direction", root.dir);
  root.style.setProperty("--float-start", rtl ? "right" : "left");
  root.style.setProperty("--float-end", rtl ? "left" : "right");
  root.style.setProperty("--scale-direction", rtl ? "-1" : "1");
  return story();
};
