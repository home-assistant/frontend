import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { getStorybookHelpers } from "@wc-toolkit/storybook-helpers";
import { html } from "lit";
import "../src/components/spinner/global";
import type { HacSpinner } from "../src/components/spinner/hac-spinner";

const { args, argTypes, template } =
  getStorybookHelpers<HacSpinner>("hac-spinner");

const meta: Meta<typeof args> = {
  title: "Components/Spinner",
  component: "hac-spinner",
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args,
  argTypes,
  render: (storyArgs) => template(storyArgs),
};

export default meta;

type Story = StoryObj<typeof args>;

export const Default: Story = {};

export const Sizes: Story = {
  render: () => html`
    <div style="display: flex; align-items: center; gap: 24px;">
      <hac-spinner size="tiny"></hac-spinner>
      <hac-spinner size="small"></hac-spinner>
      <hac-spinner size="medium"></hac-spinner>
      <hac-spinner size="large"></hac-spinner>
    </div>
  `,
};

/** Name what is in progress, so screen readers announce more than "Loading". */
export const WithLabel: Story = {
  args: { "accessible-label": "Installing update" },
};

/** Next to text that already says what is happening, hide it from screen readers. */
export const Decorative: Story = {
  render: () => html`
    <div style="display: flex; align-items: center; gap: 8px;">
      <hac-spinner size="tiny" aria-hidden="true"></hac-spinner>
      Installing update…
    </div>
  `,
};

export const CustomColors: Story = {
  // The helpers set CSS properties for the whole page, so keep them in a frame
  // on the docs page
  parameters: { docs: { story: { inline: false, height: "120px" } } },
  args: {
    "--hac-spinner-indicator-color": "#ff9800",
    "--hac-spinner-track-color": "#ffe0b2",
  },
};
