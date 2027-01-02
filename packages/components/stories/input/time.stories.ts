import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { html } from "lit";
import "../../src/components/input/time/global";
import type { HacInputTime } from "../../src/components/input/time/hac-input-time";
import { copyButton } from "../copy-button";
import { getHelpers } from "../helpers";

const { args, argTypes, template } = getHelpers<HacInputTime>("hac-input-time");

// Shows the form data the form would send
const showFormData = (ev: SubmitEvent) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  form.querySelector("output")!.value = JSON.stringify(
    Object.fromEntries(new FormData(form))
  );
};

const showValue = (ev: Event) => {
  const field = ev.currentTarget as HacInputTime;
  const [value, change] = Array.from(
    field.parentElement!.querySelectorAll("output")
  );
  (ev.type === "input" ? value : change).value = JSON.stringify(field.value);
};

const setValue = (ev: Event) => {
  const button = ev.currentTarget as HTMLButtonElement;
  button.closest("div")!.querySelector("hac-input-time")!.value = button.value;
};

const meta: Meta<typeof args> = {
  title: "Components/Input/Variants/Time",
  component: "hac-input-time",
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { ...args, label: "Start time" },
  argTypes,
  render: (storyArgs) =>
    html`<div style="max-width: 400px">${template(storyArgs)}</div>`,
};

export default meta;

type Story = StoryObj<typeof args>;

/** The language of the page decides between 12 and 24 hours. */
export const Default: Story = {
  args: { value: "14:30" },
};

export const TwentyFourHours: Story = {
  args: { value: "14:30", "hour-format": "24" },
};

/**
 * Seconds show with `seconds="always"`, or with `auto` when the value has
 * seconds other than 0.
 */
export const Seconds: Story = {
  render: () =>
    html`<div style="display: grid; gap: 24px; max-width: 400px">
      <hac-input-time
        label="Always"
        seconds="always"
        value="14:30"
      ></hac-input-time>
      <hac-input-time
        label="Auto, with seconds"
        value="14:30:15"
      ></hac-input-time>
      <hac-input-time label="Auto, without" value="14:30:00"></hac-input-time>
      <hac-input-time
        label="Never"
        seconds="never"
        value="14:30:15"
      ></hac-input-time>
    </div>`,
};

/**
 * With `auto`, the default, the seconds come and go with the values set from
 * outside. Typing never changes which segments show.
 */
export const Auto: Story = {
  render: () =>
    html`<div style="display: grid; gap: 16px; max-width: 400px">
      <hac-input-time label="Start time" value="14:30"></hac-input-time>
      <span>
        ${["14:30", "14:30:15"].map(
          (value) =>
            html`<button type="button" value=${value} @click=${setValue}>
              ${value}
            </button> `
        )}
      </span>
    </div>`,
};

/** The words for AM and PM, their place and the separator come from `locale`. */
export const Languages: Story = {
  render: () =>
    html`<div style="display: grid; gap: 24px; max-width: 400px">
      ${[
        ["en-US", "English (US)"],
        ["en-GB", "English (UK)"],
        ["de", "Deutsch"],
        ["fi", "Suomi"],
        ["es-MX", "Español (México)"],
        ["ko", "한국어"],
        ["ar-EG", "العربية"],
      ].map(
        ([locale, name]) =>
          html`<hac-input-time
            label=${name}
            locale=${locale}
            value="14:30"
          ></hac-input-time>`
      )}
    </div>`,
};

/**
 * `input` fires with every new value, `change` when someone leaves the field
 * after changing it.
 */
export const Events: Story = {
  render: () =>
    html`<div style="display: grid; gap: 16px; max-width: 400px">
      <hac-input-time
        label="Start time"
        with-clear
        @input=${showValue}
        @change=${showValue}
      ></hac-input-time>
      <div>input: <output></output></div>
      <div>change: <output></output></div>
    </div>`,
};

/** The clear button shows while something is filled in. */
export const WithClear: Story = {
  args: { value: "07:15", "with-clear": true },
};

export const WithHintAndDescription: Story = {
  args: {
    hint: "In the time zone of your home.",
    description: "The automation runs every day at this time.",
  },
};

/** `error` is for errors from the server: it shows right away. */
export const WithError: Story = {
  args: { value: "23:15", error: "The end is before the start." },
};

export const Disabled: Story = {
  args: { disabled: true, value: "14:30" },
};

/** The button in the `end` slot copies `value`, not the text in the field. */
export const Readonly: Story = {
  args: { readonly: true, value: "14:30" },
  render: (storyArgs) =>
    html`<div style="max-width: 400px">
      ${template(storyArgs, copyButton("Copy"))}
    </div>`,
};

/**
 * Leave one of the fields half filled in, or submit without a time, to see
 * the errors. A reset goes back to the `value` attribute.
 */
export const InAForm: Story = {
  render: () =>
    html`<form
      style="display: grid; gap: 16px; max-width: 400px"
      @submit=${showFormData}
    >
      <hac-input-time name="start" label="Start" required></hac-input-time>
      <hac-input-time name="end" label="End" value="22:00"></hac-input-time>
      <div style="display: flex; gap: 8px">
        <button type="submit">Save</button>
        <button type="reset">Reset</button>
      </div>
      <output></output>
    </form>`,
};
