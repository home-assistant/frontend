import { html } from "lit";
import { styleMap } from "lit/directives/style-map";
import { computeCssColor } from "./compute-color";

export const renderColorBadge = (color: string | undefined) =>
  html`<div
    style=${styleMap({
      backgroundColor: color ? computeCssColor(color) : undefined,
      borderRadius: "var(--ha-border-radius-md)",
      border: "1px solid var(--outline-color)",
      boxSizing: "border-box",
      width: "var(--ha-space-5)",
      height: "var(--ha-space-5)",
    })}
  ></div>`;
