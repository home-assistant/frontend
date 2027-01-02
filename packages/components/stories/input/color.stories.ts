import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { html } from "lit";
import "../../src/components/input/color/global";
import type { HacInputColor } from "../../src/components/input/color/hac-input-color";
import { getHelpers } from "../helpers";

const { args, argTypes, template } =
  getHelpers<HacInputColor>("hac-input-color");

const copyPath =
  "M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z";

// Copying is up to the app, like with a toast that it worked
const copyValue = (ev: Event) => {
  const field = (ev.currentTarget as HTMLElement).closest("hac-input-color");
  navigator.clipboard?.writeText(field?.value ?? "");
};

// Looks like the field's own buttons, until the library has an icon button
const copyButton = html`<button
  slot="end"
  type="button"
  aria-label="Copy color"
  style="display: inline-flex; align-items: center; justify-content: center; width: calc(var(--hac-field-min-height, 44px) - 8px); height: calc(var(--hac-field-min-height, 44px) - 8px); padding: 0; border: 0; border-radius: var(--ha-border-radius-lg); background: none; color: var(--ha-color-text-secondary); cursor: pointer"
  @click=${copyValue}
>
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="currentColor" d=${copyPath} />
  </svg>
</button>`;

// Shows the form data the form would send
const showFormData = (ev: SubmitEvent) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  form.querySelector("output")!.value = JSON.stringify(
    Object.fromEntries(new FormData(form))
  );
};

const meta: Meta<typeof args> = {
  title: "Components/Input/Variants/Color",
  component: "hac-input-color",
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { ...args, label: "Color", value: "#03a9f4" },
  argTypes,
  render: (storyArgs) =>
    html`<div style="max-width: 240px">${template(storyArgs)}</div>`,
};

export default meta;

type Story = StoryObj<typeof args>;

/**
 * The swatch opens the browser's color picker. Type or paste the hex value:
 * `#rgb` and values without `#` become `#rrggbb` once you leave the field.
 */
export const Default: Story = {
  args: { hint: "Used for the icon and the card." },
};

/** Only the swatch in the box. It takes the label. */
export const WithoutHex: Story = {
  args: { "hide-hex": true },
};

/** The button empties the field, for "no color". */
export const WithClear: Story = {
  args: { "with-clear": true },
};

export const WithClearWithoutHex: Story = {
  args: { "with-clear": true, "hide-hex": true },
};

/**
 * The hex can't be typed, only copied with a button in the `end` slot. The
 * swatch still picks a color.
 */
export const HexReadonlyWithCopy: Story = {
  args: { "hex-readonly": true },
  render: (storyArgs) =>
    html`<div style="max-width: 240px">
      ${template(storyArgs, copyButton)}
    </div>`,
};

/** Without a color, the swatch is crossed out. */
export const Empty: Story = {
  args: { value: "", "with-clear": true },
};

export const Disabled: Story = {
  args: { disabled: true },
};

/** `error` is for errors from the server: it shows right away. */
export const WithError: Story = {
  args: { error: "This color is too light for the text on it." },
};

/**
 * Only the round swatch, for rows with their label elsewhere. The label, hint
 * and error are for screen readers; an error is a ring around the swatch.
 */
export const Swatch: Story = {
  args: { appearance: "swatch", label: "Primary color" },
};

export const SwatchStates: Story = {
  render: () =>
    html`<div style="display: flex; gap: 16px; align-items: center">
      <hac-input-color
        appearance="swatch"
        label="Primary color"
        value="#03a9f4"
      ></hac-input-color>
      <hac-input-color
        appearance="swatch"
        label="Accent color"
        value="#ff9800"
      ></hac-input-color>
      <hac-input-color
        appearance="swatch"
        label="No color"
        value=""
      ></hac-input-color>
      <hac-input-color
        appearance="swatch"
        label="Disabled"
        value="#4caf50"
        disabled
      ></hac-input-color>
      <hac-input-color
        appearance="swatch"
        label="With error"
        value="#ffffff"
        error="Too light"
      ></hac-input-color>
      <hac-input-color
        appearance="swatch"
        label="Red with error"
        value="#f44336"
        error="Too close to the error color"
      ></hac-input-color>
    </div>`,
};

/** Submit to see the form data. Clear a required field to see the error. */
export const InAForm: Story = {
  render: () =>
    html`<form
      style="display: flex; flex-direction: column; gap: 16px; max-width: 240px"
      @submit=${showFormData}
    >
      <hac-input-color
        label="Primary color"
        name="primary"
        value="#03a9f4"
        required
        with-clear
      ></hac-input-color>
      <hac-input-color
        label="Accent color"
        name="accent"
        value="#ff9800"
        with-clear
        hide-hex
      ></hac-input-color>
      <hac-input-color
        appearance="swatch"
        label="Badge color"
        name="badge"
        value="#4caf50"
      ></hac-input-color>
      <button>Submit</button>
      <output></output>
    </form>`,
};
