import { html } from "lit";

/** Renders an icon path as a decorative 24×24 SVG with the class `icon`. */
export const renderIcon = (path: string) =>
  html`<svg
    class="icon"
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
  >
    <path d=${path}></path>
  </svg>`;
