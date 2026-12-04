import {
  setCustomElementsManifest,
  type Preview,
} from "@storybook/web-components-vite";
import { setStorybookHelpersConfig } from "@wc-toolkit/storybook-helpers";
import manifest from "@home-assistant/components/custom-elements.json";
import { brandTheme } from "./brand";
import { withHomeAssistantTheme } from "./theme";

// Controls, templates and the API tables on the docs pages come from the JSDoc
setCustomElementsManifest(manifest);
setStorybookHelpersConfig({ hideArgRef: true, useCssPropTypes: true });

const preview: Preview = {
  decorators: [withHomeAssistantTheme],
  globalTypes: {
    theme: {
      description: "Home Assistant theme",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
    direction: {
      description: "Text direction",
      toolbar: {
        title: "Direction",
        icon: "transfer",
        items: [
          { value: "ltr", title: "Left to right" },
          { value: "rtl", title: "Right to left" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light",
    direction: "ltr",
  },
  parameters: {
    controls: { expanded: true },
    docs: { theme: brandTheme },
    options: {
      storySort: { order: ["Introduction", "Components"] },
    },
  },
};

export default preview;
