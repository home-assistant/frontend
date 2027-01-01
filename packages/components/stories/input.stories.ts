import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { html } from "lit";
import "../src/components/input/global";
import type { HacInput } from "../src/components/input/hac-input";
import { getHelpers } from "./helpers";

const { args, argTypes, template } = getHelpers<HacInput>("hac-input");

const icon = (path: string) =>
  html`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="currentColor" d=${path} />
  </svg>`;

const magnifyPath =
  "M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z";
const copyPath =
  "M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z";

// Copying is up to the app, like with a toast that it worked
const copyValue = (ev: Event) => {
  const field = (ev.currentTarget as HTMLElement).closest("hac-input");
  navigator.clipboard?.writeText(field?.value ?? "");
};

// Looks like the field's own buttons, until the library has an icon button
const iconButtonStyle = document.createElement("style");
iconButtonStyle.textContent = `
  .icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: calc(var(--hac-field-min-height, 44px) - 8px);
    height: calc(var(--hac-field-min-height, 44px) - 8px);
    padding: 0;
    border: 0;
    border-radius: var(--ha-border-radius-lg);
    background: none;
    color: var(--ha-color-text-secondary);
    cursor: pointer;
  }
  .icon-button:hover {
    background-color: color-mix(in srgb, currentColor 10%, transparent);
    color: var(--ha-color-text-primary);
  }
  .icon-button:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
  }
`;
document.head.append(iconButtonStyle);

const copyButton = (name: string) =>
  html`<button
    slot="end"
    class="icon-button"
    type="button"
    aria-label=${name}
    @click=${copyValue}
  >
    ${icon(copyPath)}
  </button>`;

const preventSubmit = (ev: SubmitEvent) => ev.preventDefault();

// Shows the form data the form would send
const showFormData = (ev: SubmitEvent) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  form.querySelector("output")!.value = JSON.stringify(
    Object.fromEntries(new FormData(form))
  );
};

const meta: Meta<typeof args> = {
  title: "Components/Input",
  component: "hac-input",
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { ...args, label: "Name" },
  argTypes,
  render: (storyArgs) =>
    html`<div style="max-width: 400px">${template(storyArgs)}</div>`,
};

export default meta;

type Story = StoryObj<typeof args>;

export const Default: Story = {};

/** Help text with links goes behind the (i), in the `description` slot. */
export const WithDescription: Story = {
  args: {
    label: "Username",
    autocomplete: "username",
  },
  render: (storyArgs) =>
    html`<div style="max-width: 400px">
      ${template(
        storyArgs,
        html`<span slot="description">
          Use the username you made when you set up Home Assistant.
          <a href="https://www.home-assistant.io/docs/authentication/"
            >Learn more</a
          >
        </span>`
      )}
    </div>`,
};

/**
 * Change the value and leave the field, or press Enter to submit, to see the
 * error. Its text comes from `translations`, else from the browser.
 */
export const Validation: Story = {
  args: {
    label: "Device name",
    hint: "At least 3 characters.",
    required: true,
    minlength: 3,
    translations: {
      valueMissing: "Enter a device name.",
      tooShort: "Use at least 3 characters.",
    },
  },
  render: (storyArgs) =>
    html`<form style="max-width: 400px" @submit=${preventSubmit}>
      ${template(storyArgs)}
    </form>`,
};

/** `error` is for errors from the server: it shows right away. */
export const WithError: Story = {
  args: {
    label: "Entity ID",
    value: "kitchen_ceiling",
    "input-prefix": "light.",
    error: "This entity ID is already in use.",
  },
};

/**
 * `input-prefix` and `input-suffix` are read after the hint, never as part of
 * the name. Buttons in the `end` slot need their own name.
 */
export const PrefixSuffixAndButtons: Story = {
  args: {
    label: "Entity ID",
    hint: "Automations that use the old ID stop working.",
    value: "kitchen_ceiling",
    "input-prefix": "light.",
  },
  render: (storyArgs) =>
    html`<div style="display: grid; gap: 24px; max-width: 400px">
      ${template(storyArgs, copyButton("Copy entity ID"))}
      <hac-input
        style="max-width: 160px"
        label="Target temperature"
        type="number"
        value="21"
        input-suffix="°C"
        min="5"
        max="30"
        step="0.5"
        required
        without-spin-buttons
      ></hac-input>
    </div>`,
};

export const Password: Story = {
  args: {
    label: "Password",
    type: "password",
    "password-toggle": true,
    autocomplete: "current-password",
    required: true,
  },
};

/** The clear button shows while the field has a value. */
export const WithClear: Story = {
  args: {
    label: "Device name",
    value: "Living room lamp",
    "with-clear": true,
  },
};

/**
 * A search field: the label stays the name for screen readers and shows as
 * the placeholder.
 */
export const WithoutVisibleLabel: Story = {
  args: {
    label: "Search entities",
    type: "search",
    "hide-label": true,
    "with-clear": true,
    autocomplete: "off",
    enterkeyhint: "search",
    "--hac-field-min-height": "40px",
  },
  parameters: { docs: { story: { inline: false, height: "120px" } } },
  render: (storyArgs) =>
    html`<div style="max-width: 400px">
      ${template(
        storyArgs,
        html`<span
          slot="start"
          style="display: flex; color: var(--secondary-text-color)"
          >${icon(magnifyPath)}</span
        >`
      )}
    </div>`,
};

export const Disabled: Story = {
  args: { disabled: true, value: "Ada Lovelace" },
};

/**
 * The value can be selected and copied, but not changed. Unlike a disabled
 * field, it can be focused, screen readers read it, and a form sends it.
 */
export const Readonly: Story = {
  args: {
    label: "Webhook ID",
    hint: "Use it in the URL that calls the automation.",
    readonly: true,
    value: "kitchen_motion_3f9a2c",
  },
  render: (storyArgs) =>
    html`<div style="max-width: 400px">
      ${template(storyArgs, copyButton("Copy webhook ID"))}
    </div>`,
};

/**
 * A short line below the box for what people need while they type. Use it
 * sparingly: longer help goes behind the (i), with `description`.
 */
export const WithHint: Story = {
  args: { hint: "As it appears on your ID." },
};

/**
 * Takes part in forms like a native input: `name` and `value` go into the
 * form data, a reset goes back to the `value` attribute, and an invalid field
 * stops the submit and gets focus.
 */
export const InAForm: Story = {
  render: () =>
    html`<form
      style="display: grid; gap: 16px; max-width: 400px"
      @submit=${showFormData}
    >
      <hac-input name="name" label="Name" required></hac-input>
      <hac-input
        name="email"
        label="Email"
        type="email"
        autocomplete="email"
        hint="For notifications only."
      ></hac-input>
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
  parameters: { docs: { story: { inline: false, height: "160px" } } },
  args: {
    "--hac-field-min-height": "56px",
    "--hac-field-border-radius": "8px",
    "--hac-field-background": "var(--ha-color-surface-default)",
    "--hac-field-focus-color": "var(--ha-color-border-success-loud)",
  },
};
