import { create } from "storybook/theming/create";

const dark = matchMedia("(prefers-color-scheme: dark)").matches;

// Storybook's own interface and docs pages follow the system setting. The
// toolbar switch only changes the Home Assistant theme of the stories.
export const brandTheme = create({
  base: dark ? "dark" : "light",
  brandTitle: "Home Assistant Components",
  brandUrl:
    "https://github.com/home-assistant/frontend/tree/dev/packages/components",
  brandTarget: "_blank",
  colorPrimary: "#18bcf2",
  colorSecondary: dark ? "#37c8fd" : "#009ac7",
  fontBase: "Roboto, system-ui, sans-serif",
});
