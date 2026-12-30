import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { html } from "lit";
import "../src/components/textarea/global";
import type { HacTextarea } from "../src/components/textarea/hac-textarea";
import { getHelpers } from "./helpers";

const { args, argTypes, template } = getHelpers<HacTextarea>("hac-textarea");

const preventSubmit = (ev: SubmitEvent) => ev.preventDefault();

// Shows the form data the form would send
const showFormData = (ev: SubmitEvent) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  form.querySelector("output")!.value = JSON.stringify(
    Object.fromEntries(new FormData(form))
  );
};

// Like a page would style it
const noResizeStyle = document.createElement("style");
noResizeStyle.textContent = `
  .no-resize hac-textarea::part(textarea) {
    resize: none;
  }
`;
document.head.append(noResizeStyle);

const longText =
  "Turns on the hallway lights when someone comes home after sunset.\n\nOnly runs while the alarm is off, so the lights don't turn on while we're away. Uses the motion sensor at the front door and the one in the hallway.\n\nAdded after the old timer automation kept the lights on all night.";

const meta: Meta<typeof args> = {
  title: "Components/Textarea",
  component: "hac-textarea",
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { ...args, label: "Description" },
  argTypes,
  render: (storyArgs) =>
    html`<div style="max-width: 400px">${template(storyArgs)}</div>`,
};

export default meta;

type Story = StoryObj<typeof args>;

export const Default: Story = {};

/**
 * Grows with the text up to `--hac-textarea-max-height`, then scrolls.
 * `rows` is the smallest height.
 */
export const AutoGrow: Story = {
  args: {
    label: "Message",
    "auto-grow": true,
    rows: 1,
    value: longText,
  },
};

/**
 * People can change the height with the handle in the corner. Without it, the
 * height comes from `rows`.
 */
export const WithoutResizeHandle: Story = {
  args: { label: "Notes", rows: 3 },
  render: (storyArgs) =>
    html`<div style="max-width: 400px" class="no-resize">
      ${template(storyArgs)}
    </div>`,
};

/** Help text with links goes behind the (i), in the `description` slot. */
export const WithDescription: Story = {
  args: { label: "Message", "auto-grow": true, rows: 2 },
  render: (storyArgs) =>
    html`<div style="max-width: 400px">
      ${template(
        storyArgs,
        html`<span slot="description">
          Text to send to the speaker. Some voices read
          <a href="https://www.w3.org/TR/speech-synthesis11/">SSML</a> tags.
        </span>`
      )}
    </div>`,
};

/**
 * Change the value and leave the field, or submit the form, to see the error.
 * Its text comes from `translations`, else from the browser.
 */
export const Validation: Story = {
  args: {
    label: "Feedback",
    hint: "Between 10 and 200 characters.",
    required: true,
    minlength: 10,
    maxlength: 200,
    translations: {
      valueMissing: "Enter your feedback.",
      tooShort: "Use at least 10 characters.",
    },
  },
  render: (storyArgs) =>
    html`<form
      style="display: grid; gap: 16px; max-width: 400px"
      @submit=${preventSubmit}
    >
      ${template(storyArgs)}
      <div><button type="submit">Send</button></div>
    </form>`,
};

/** `error` is for errors from the server: it shows right away. */
export const WithError: Story = {
  args: {
    label: "Message",
    value: "Hello <break time=3s>",
    error: "The text has an SSML tag that isn't closed.",
  },
};

export const Disabled: Story = {
  args: { disabled: true, value: "Turns on the hallway lights." },
};

/**
 * The value can be selected and copied, but not changed. Unlike a disabled
 * field, it can be focused, screen readers read it, and a form sends it.
 */
export const Readonly: Story = {
  args: { readonly: true, "auto-grow": true, rows: 1, value: longText },
};

/**
 * A short line below the box for what people need while they type. Use it
 * sparingly: longer help goes behind the (i), with `description`.
 */
export const WithHint: Story = {
  args: { label: "Notes", hint: "Only you can see these notes." },
};

/**
 * Takes part in forms like a native textarea: `name` and `value` go into the
 * form data, line breaks included, and a reset goes back to the `value`
 * attribute. Enter starts a new line and doesn't submit.
 */
export const InAForm: Story = {
  render: () =>
    html`<form
      style="display: grid; gap: 16px; max-width: 400px"
      @submit=${showFormData}
    >
      <hac-textarea
        name="description"
        label="Description"
        value="Turns on the hallway lights."
        auto-grow
        rows="2"
      ></hac-textarea>
      <div style="display: flex; gap: 8px">
        <button type="submit">Save</button>
        <button type="reset">Reset</button>
      </div>
      <output></output>
    </form>`,
};

export const CustomStyle: Story = {
  // The helpers set CSS properties for the whole page, so keep them in a frame
  // on the docs page
  parameters: { docs: { story: { inline: false, height: "200px" } } },
  args: {
    "auto-grow": true,
    rows: 1,
    value: longText,
    "--hac-textarea-max-height": "100px",
    "--hac-field-border-radius": "8px",
    "--hac-field-background": "var(--ha-color-surface-default)",
  },
};
