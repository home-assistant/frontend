import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { getStorybookHelpers } from "@wc-toolkit/storybook-helpers";
import { html } from "lit";
import "../src/components/popover/global";
import type { HacPopover } from "../src/components/popover/hac-popover";

const { args, argTypes, template } =
  getStorybookHelpers<HacPopover>("hac-popover");

const infoIcon = html`<svg viewBox="0 0 24 24" width="20" height="20">
  <path
    fill="currentColor"
    d="M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z"
  />
</svg>`;

const content = html`
  Use the username and password you made when you set up Home Assistant.
  <a href="https://www.home-assistant.io/docs/authentication/">Learn more</a>
`;

// Docs pages show several stories in one document, the first one twice, so
// each example gets its own anchor id. It stays the same across renders,
// because the controls follow attribute changes and would render again.
const exampleIds = new WeakMap<HTMLElement, string>();
let lastExampleId = 0;
const exampleId = (canvas: HTMLElement): string => {
  let id = exampleIds.get(canvas);
  if (!id) {
    id = `popover-example-${++lastExampleId}`;
    exampleIds.set(canvas, id);
  }
  return id;
};

const meta: Meta<typeof args> = {
  title: "Components/Popover",
  component: "hac-popover",
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args,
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
  render: (storyArgs, { canvasElement }) => {
    const id = exampleId(canvasElement);
    return html`
      <button id=${`${id}-anchor`}>More info</button>
      ${template({ ...storyArgs, for: `${id}-anchor` }, content)}
    `;
  },
};

export default meta;

type Story = StoryObj<typeof args>;

export const Default: Story = {};

export const Open: Story = {
  args: { open: true },
};

/** An info button next to a title. Hover opens it with a mouse, a click pins it. */
export const InfoButton: Story = {
  args: { trigger: "hover" },
  render: (storyArgs, { canvasElement }) => {
    const id = exampleId(canvasElement);
    return html`
      <div style="display: flex; align-items: center; gap: 4px;">
        <strong>Log in</strong>
        <button
          id=${`${id}-anchor`}
          aria-label="About logging in"
          style="display: inline-flex; padding: 4px; border: none; border-radius: 50%; background: none; color: var(--ha-color-text-secondary); cursor: pointer;"
        >
          ${infoIcon}
        </button>
        ${template(
          { ...storyArgs, for: `${id}-anchor` },
          html`<strong>Logging in</strong><br />
            Use the username and password you made when you set up Home
            Assistant. If you have lost them, the owner of this home can reset
            them for you.`
        )}
      </div>
    `;
  },
};

/** With `trigger="manual"` only `open`, `show()` and `hide()` open it. */
export const Manual: Story = {
  args: { trigger: "manual", open: true, placement: "right" },
};

export const CustomStyle: Story = {
  // The helpers set CSS properties for the whole page, so keep them in a frame
  // on the docs page
  parameters: { docs: { story: { inline: false, height: "260px" } } },
  args: {
    open: true,
    "--hac-popover-max-width": "160px",
    "--hac-popover-border-radius": "0",
    "--hac-popover-background-color":
      "var(--ha-color-fill-primary-normal-resting)",
    "--hac-popover-border": "2px solid var(--ha-color-border-primary-loud)",
    "--hac-popover-box-shadow": "none",
  },
};

/** Flips to the other side, or shifts along it, when there is no room. */
export const Placements: Story = {
  render: (_storyArgs, { canvasElement }) => {
    const id = exampleId(canvasElement);
    return html`
      <div style="display: flex; flex-wrap: wrap; gap: 8px;">
        ${(["top", "right", "bottom-end", "left"] as const).map(
          (placement) => html`
            <button id=${`${id}-${placement}`}>${placement}</button>
            <hac-popover for=${`${id}-${placement}`} placement=${placement}>
              Placed at ${placement}.
            </hac-popover>
          `
        )}
      </div>
    `;
  },
};

/** Follows its anchor while the container scrolls, and hides while the anchor is scrolled out of view. */
export const InScrollingContainer: Story = {
  render: (storyArgs, { canvasElement }) => {
    const id = exampleId(canvasElement);
    return html`
      <div
        style="height: 160px; width: 280px; overflow: auto; border: 1px solid var(--ha-color-border-neutral-quiet);"
      >
        <div style="padding: 120px 16px 240px;">
          <button id=${`${id}-anchor`}>Scroll me</button>
          ${template({ ...storyArgs, for: `${id}-anchor` }, content)}
        </div>
      </div>
    `;
  },
};

/** Scrolls inside when the content is taller than the room left on screen. */
export const LongContent: Story = {
  render: (storyArgs, { canvasElement }) => {
    const id = exampleId(canvasElement);
    return html`
      <button id=${`${id}-anchor`}>Long</button>
      ${template(
        { ...storyArgs, for: `${id}-anchor` },
        html`${Array.from(
          { length: 6 },
          () =>
            html`<p>
              Use the username and password you made when you set up Home
              Assistant. If you have lost them, the owner of this home can reset
              them for you.
            </p>`
        )}`
      )}
    `;
  },
};

const openNextDialog = (ev: Event) => {
  (
    (ev.target as HTMLElement).nextElementSibling as HTMLDialogElement
  ).showModal();
};

/** Shows above a modal dialog. Escape closes the popover first, then the dialog. */
export const InDialog: Story = {
  render: (storyArgs, { canvasElement }) => {
    const id = exampleId(canvasElement);
    return html`
      <button @click=${openNextDialog}>Open dialog</button>
      <dialog aria-label="Example dialog">
        <p>
          Inside the dialog
          <button id=${`${id}-anchor`}>Info</button>
          ${template({ ...storyArgs, for: `${id}-anchor` }, content)}
        </p>
        <form method="dialog"><button>Close</button></form>
      </dialog>
    `;
  },
};
