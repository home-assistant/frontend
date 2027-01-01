import type { StorybookConfig } from "@storybook/web-components-vite";

const config: StorybookConfig = {
  framework: "@storybook/web-components-vite",
  stories: ["../stories/**/*.mdx", "../stories/**/*.stories.ts"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  core: { disableTelemetry: true },
  staticDirs: [
    {
      from: "../../../node_modules/roboto-fontface/fonts/roboto",
      to: "/static/fonts/roboto",
    },
    { from: "../../../public/static/icons", to: "/static/icons" },
  ],
  managerHead: (head) => `${head}
    <link rel="icon" href="static/icons/favicon-32x32.png" />
  `,
  viteFinal: (viteConfig) => ({
    ...viteConfig,
    define: {
      ...viteConfig.define,
      // The theme's font faces load from here. Relative, so a build works
      // under any path, like a preview deploy.
      __STATIC_PATH__: JSON.stringify("static/"),
    },
  }),
};

export default config;
