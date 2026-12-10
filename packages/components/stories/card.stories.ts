import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { getStorybookHelpers } from "@wc-toolkit/storybook-helpers";
import { html } from "lit";
import "../src/components/card/global";
import type { HacCard } from "../src/components/card/hac-card";

const { args, argTypes, template } = getStorybookHelpers<HacCard>("hac-card");

const header = html`<h2
  slot="header"
  style="margin: 0; padding: 16px; font-size: 20px; font-weight: 500;"
>
  Living room
</h2>`;

const body = html`The lights are on and the temperature is 21 °C.`;

const footer = html`<button slot="footer">Turn off</button>`;

const meta: Meta<typeof args> = {
  title: "Components/Card",
  component: "hac-card",
  tags: ["autodocs"],
  args,
  argTypes,
  render: (storyArgs) => template(storyArgs, html`${header}${body}${footer}`),
  decorators: [
    (story) => html`<div style="max-width: 360px;">${story()}</div>`,
  ],
};

export default meta;

type Story = StoryObj<typeof args>;

export const Default: Story = {};

export const Raised: Story = {
  args: { appearance: "raised" },
};

/** Without a header the content keeps its top padding; an empty footer is hidden. */
export const ContentOnly: Story = {
  render: (storyArgs) => template(storyArgs, body),
};

export const CustomStyle: Story = {
  // The helpers set CSS properties for the whole page, so keep them in a frame
  // on the docs page
  parameters: { docs: { story: { inline: false, height: "220px" } } },
  args: {
    "--hac-card-border-radius": "24px",
    "--hac-card-content-padding": "24px",
  },
};
