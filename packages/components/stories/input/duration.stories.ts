import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { html } from "lit";
import "../../src/components/input/duration/global";
import type { HacInputDuration } from "../../src/components/input/duration/hac-input-duration";
import { copyButton } from "../copy-button";
import { getHelpers } from "../helpers";

const { args, argTypes, template } =
  getHelpers<HacInputDuration>("hac-input-duration");

// Shows the form data the form would send
const showFormData = (ev: SubmitEvent) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  form.querySelector("output")!.value = JSON.stringify(
    Object.fromEntries(new FormData(form))
  );
};

const showValue = (ev: Event) => {
  const field = ev.currentTarget as HacInputDuration;
  const [value, change] = Array.from(
    field.parentElement!.querySelectorAll("output")
  );
  (ev.type === "input" ? value : change).value = JSON.stringify(field.value);
};

const setValue = (ev: Event) => {
  const button = ev.currentTarget as HTMLButtonElement;
  button.closest("div")!.querySelector("hac-input-duration")!.value =
    button.value;
};

const meta: Meta<typeof args> = {
  title: "Components/Input/Variants/Duration",
  component: "hac-input-duration",
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { ...args, label: "Duration" },
  argTypes,
  render: (storyArgs) =>
    html`<div style="max-width: 400px">${template(storyArgs)}</div>`,
};

export default meta;

type Story = StoryObj<typeof args>;

export const Default: Story = {
  args: { value: "01:30:00" },
};

/** Without units, say in the label or hint what the numbers are. */
export const Colons: Story = {
  args: {
    value: "01:30:00",
    format: "colons",
    hint: "Hours, minutes and seconds.",
  },
};

/** Which parts show, and what `auto` does with values that need them. */
export const Parts: Story = {
  render: () =>
    html`<div style="display: grid; gap: 24px; max-width: 400px">
      <hac-input-duration
        label="Everything"
        days="always"
        milliseconds="always"
        sign="always"
        value="-26:30:15.250"
      ></hac-input-duration>
      <hac-input-duration
        label="Without seconds"
        seconds="never"
        value="01:30"
      ></hac-input-duration>
      <hac-input-duration
        label="26 hours without days"
        value="26:00:00"
      ></hac-input-duration>
      <hac-input-duration
        label="26 hours with days on auto"
        days="auto"
        value="26:00:00"
      ></hac-input-duration>
      <hac-input-duration
        label="Half a second"
        value="00:00:00.5"
      ></hac-input-duration>
      <hac-input-duration
        label="Negative"
        value="-00:05:00"
      ></hac-input-duration>
    </div>`,
};

/**
 * With `auto`, a part comes and goes with the values set from outside. It is
 * the default for the sign and milliseconds. Typing never changes which parts show.
 */
export const Auto: Story = {
  render: () =>
    html`<div style="display: grid; gap: 16px; max-width: 400px">
      <hac-input-duration
        label="Duration"
        days="auto"
        value="00:05:00"
      ></hac-input-duration>
      <span>
        ${["00:05:00", "-00:05:00", "00:00:00.5", "26:00:00"].map(
          (value) =>
            html`<button type="button" value=${value} @click=${setValue}>
              ${value}
            </button> `
        )}
      </span>
    </div>`,
};

/** The units come from `locale`. */
export const Languages: Story = {
  render: () =>
    html`<div style="display: grid; gap: 24px; max-width: 400px">
      ${[
        ["en", "English"],
        ["de", "Deutsch"],
        ["fr", "Français"],
        ["ko", "한국어"],
        ["ar", "العربية"],
        ["sw", "Kiswahili"],
      ].map(
        ([locale, name]) =>
          html`<hac-input-duration
            label=${name}
            locale=${locale}
            days="always"
            value="26:30:15"
          ></hac-input-duration>`
      )}
    </div>`,
};

/**
 * Type 90 minutes and leave the field: they become 1 hour and 30 minutes.
 * `input` fires with every new value, `change` when someone leaves the field.
 */
export const Events: Story = {
  render: () =>
    html`<div style="display: grid; gap: 16px; max-width: 400px">
      <hac-input-duration
        label="Duration"
        with-clear
        @input=${showValue}
        @change=${showValue}
      ></hac-input-duration>
      <div>input: <output></output></div>
      <div>change: <output></output></div>
    </div>`,
};

/** The clear button shows while something is filled in. */
export const WithClear: Story = {
  args: { value: "00:05:00", "with-clear": true },
};

/** `error` is for errors from the server: it shows right away. */
export const WithError: Story = {
  args: { value: "48:00:00", error: "Use at most a day." },
};

export const Disabled: Story = {
  args: { disabled: true, value: "01:30:00" },
};

/** The button in the `end` slot copies `value`, not the text in the field. */
export const Readonly: Story = {
  args: { readonly: true, value: "01:30:00" },
  render: (storyArgs) =>
    html`<div style="max-width: 400px">
      ${template(storyArgs, copyButton("Copy"))}
    </div>`,
};

/** Submit without a duration to see the error. */
export const InAForm: Story = {
  render: () =>
    html`<form
      style="display: grid; gap: 16px; max-width: 400px"
      @submit=${showFormData}
    >
      <hac-input-duration
        name="delay"
        label="Delay"
        required
      ></hac-input-duration>
      <hac-input-duration
        name="offset"
        label="Offset"
        sign="always"
        value="-00:15:00"
      ></hac-input-duration>
      <div style="display: flex; gap: 8px">
        <button type="submit">Save</button>
        <button type="reset">Reset</button>
      </div>
      <output></output>
    </form>`,
};
