import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { getStorybookHelpers } from "@wc-toolkit/storybook-helpers";
import { html } from "lit";
import "../src/components/info-button/global";
import type { HacInfoButton } from "../src/components/info-button/hac-info-button";

const { args, argTypes, template } =
  getStorybookHelpers<HacInfoButton>("hac-info-button");

const content = html`
  Use the username and password you made when you set up Home Assistant.
  <a href="https://www.home-assistant.io/docs/authentication/">Learn more</a>
`;

const meta: Meta<typeof args> = {
  title: "Components/Info button",
  component: "hac-info-button",
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { ...args, "accessible-label": "About logging in" },
  argTypes: {
    ...argTypes,
    // The type comes from Floating UI, so the manifest has no values for it
    placement: {
      ...argTypes.placement,
      control: "select",
      options: [
        "top",
        "top-start",
        "top-end",
        "right",
        "right-start",
        "right-end",
        "bottom",
        "bottom-start",
        "bottom-end",
        "left",
        "left-start",
        "left-end",
      ],
    },
  },
  render: (storyArgs) => template(storyArgs, content),
};

export default meta;

type Story = StoryObj<typeof args>;

export const Default: Story = {};

export const Open: Story = {
  args: { open: true },
};

/** Next to a title, the usual place for it. */
export const NextToTitle: Story = {
  render: (storyArgs) => html`
    <div style="display: flex; align-items: center; gap: 4px;">
      <strong>Log in</strong>
      ${template(storyArgs, content)}
    </div>
  `,
};

/** The icon is decoration, so the name still comes from `accessible-label`. */
export const CustomIcon: Story = {
  args: { "accessible-label": "Why is this disabled?" },
  render: (storyArgs) =>
    template(
      storyArgs,
      html`<svg slot="icon" viewBox="0 0 24 24" fill="currentColor">
          <path
            d="M10,19H13V22H10V19M12,2C17.35,2.22 19.68,7.62 16.5,11.67C15.67,12.67 14.33,13.33 13.67,14.17C13,15 13,16 13,17H10C10,15.33 10,13.92 10.67,12.92C11.33,11.92 12.67,11.33 13.5,10.67C15.92,8.43 15.32,5.26 12,5A3,3 0 0,0 9,8H6A6,6 0 0,1 12,2Z"
          /></svg
        >This entity is managed by an integration, so its settings can't be
        changed here.`
    ),
};

export const Disabled: Story = {
  args: { disabled: true },
};

export const CustomStyle: Story = {
  // The helpers set CSS properties for the whole page, so keep them in a frame
  // on the docs page
  parameters: { docs: { story: { inline: false, height: "200px" } } },
  args: {
    "--hac-info-button-size": "40px",
    "--hac-info-button-icon-size": "24px",
    "--hac-info-button-border-radius": "50%",
    "--hac-info-button-color": "var(--ha-color-text-link)",
    "--hac-info-button-hover-color": "var(--ha-color-on-primary-loud)",
    "--hac-info-button-hover-background":
      "var(--ha-color-fill-primary-loud-resting)",
  },
};
