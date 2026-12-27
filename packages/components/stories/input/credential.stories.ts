import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { html } from "lit";
import "../../src/components/input/credential/global";
import type { HacInputCredential } from "../../src/components/input/credential/hac-input-credential";
import { getHelpers } from "../helpers";

const { args, argTypes, template } = getHelpers<HacInputCredential>(
  "hac-input-credential"
);

const SIGNED_IN = "signed-in";

interface SignInResult {
  value: string;
  formData: string;
  passwordLength: number;
}

// Toolbar changes, like the theme, change the URL too
const storyId = () => new URLSearchParams(window.location.search).get("id");

// Like the Home Assistant login: validate, wait for the server, then leave the
// page. Password managers offer to save the login when the page changes.
const signIn = async (ev: Event) => {
  ev.preventDefault();
  const story = storyId();
  const form = (ev.currentTarget as HTMLElement).closest("form")!;
  const fields = Array.from(
    form.querySelectorAll<HacInputCredential>("hac-input-credential")
  );
  if (!fields.every((field) => field.reportValidity())) {
    return;
  }
  const button = form.querySelector<HTMLButtonElement>(":scope > button")!;
  button.disabled = true;
  button.textContent = "Logging in…";
  // What the fields and the form data hold, to compare after the page load.
  // Kept out of the URL, which ends up in the history.
  const result: SignInResult = {
    value: fields[0].value,
    formData: String(new FormData(form).get("username")),
    passwordLength: fields[1].value.length,
  };
  await new Promise((resolve) => {
    setTimeout(resolve, 600);
  });
  // Another story was opened in the meantime
  if (!form.isConnected || storyId() !== story) {
    return;
  }
  try {
    sessionStorage.setItem(SIGNED_IN, JSON.stringify(result));
  } catch (_err) {
    // The page after it shows no values then
  }
  const url = new URL(window.location.href);
  url.searchParams.set(SIGNED_IN, "");
  window.location.assign(url.href);
};

// Enter on the password button shows the password instead
const signInOnEnter = (ev: KeyboardEvent) => {
  if (ev.key === "Enter" && !(ev.target as Element).closest("button")) {
    signIn(ev);
  }
};

// Taken once per page load, so going back to an older result page doesn't
// show a newer login, and kept for rerenders like a theme switch
let pageResult: SignInResult | undefined;
let resultRead = false;

const readResult = (): SignInResult | undefined => {
  if (resultRead) {
    return pageResult;
  }
  resultRead = true;
  try {
    pageResult =
      JSON.parse(sessionStorage.getItem(SIGNED_IN) ?? "null") ?? undefined;
    sessionStorage.removeItem(SIGNED_IN);
  } catch (_err) {
    pageResult = undefined;
  }
  return pageResult;
};

const signedIn = () => {
  const result = readResult();
  const url = new URL(window.location.href);
  url.searchParams.delete(SIGNED_IN);
  return html`<p>
      ${
        result
          ? html`Logged in as <strong>${result.value}</strong>.<br />
              Form data: <strong>${result.formData}</strong>, password with
              ${result.passwordLength} characters.`
          : "Logged in."
      }
    </p>
    <a href=${url.href}>Log out</a>`;
};

const meta: Meta<typeof args> = {
  title: "Components/Input/Variants/Credential",
  component: "hac-input-credential",
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    ...args,
    label: "Username",
    name: "username",
    autocomplete: "username",
  },
  argTypes,
  render: (storyArgs) =>
    html`<div style="max-width: 400px">${template(storyArgs)}</div>`,
};

export default meta;

type Story = StoryObj<typeof args>;

/** Help text goes behind the (i), with `description`. Text only, no slots. */
export const Default: Story = {
  args: { description: "The name you chose when you created your account." },
};

/** The button shows the password as text, for people to check it. */
export const Password: Story = {
  args: {
    label: "Password",
    name: "password",
    type: "password",
    autocomplete: "current-password",
    "password-toggle": true,
    required: true,
  },
};

/**
 * Built like the Home Assistant login, everything in the light DOM. The
 * button and Enter validate the fields, wait like for the server, then load
 * the page again. Password managers offer to save the login then, and fill it
 * in on the next visit.
 */
export const LoginForm: Story = {
  render: () => {
    if (new URLSearchParams(window.location.search).has(SIGNED_IN)) {
      return signedIn();
    }
    return html`<form
      style="display: flex; flex-direction: column; gap: 16px; max-width: 336px"
      @submit=${signIn}
      @keypress=${signInOnEnter}
    >
      <hac-input-credential
        label="Username"
        name="username"
        autocomplete="username"
        required
        autofocus
      ></hac-input-credential>
      <hac-input-credential
        label="Password"
        name="password"
        type="password"
        autocomplete="current-password"
        password-toggle
        required
      ></hac-input-credential>
      <button type="button" @click=${signIn}>Log in</button>
    </form>`;
  },
};
