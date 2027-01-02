import { html } from "lit";
import type { HacInput } from "../src/components/input/hac-input";

export const icon = (path: string) =>
  html`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="currentColor" d=${path} />
  </svg>`;

const copyPath =
  "M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z";

// Copying is up to the app, like with a toast that it worked
const copyValue = (ev: Event) => {
  const field = (ev.currentTarget as HTMLElement).parentElement as HacInput;
  navigator.clipboard?.writeText(field.value);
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

export const copyButton = (name: string) =>
  html`<button
    slot="end"
    class="icon-button"
    type="button"
    aria-label=${name}
    @click=${copyValue}
  >
    ${icon(copyPath)}
  </button>`;
