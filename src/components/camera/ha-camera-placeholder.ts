import { mdiVideoOffOutline } from "@mdi/js";
import { css, html, LitElement } from "lit";
import { customElement } from "lit/decorators";
import "../ha-svg-icon";

/**
 * @element ha-camera-placeholder
 *
 * @summary Shows instead of a camera's picture when there is none, like
 * while the camera is unavailable.
 */
@customElement("ha-camera-placeholder")
export class HaCameraPlaceholder extends LitElement {
  protected render() {
    return html`<ha-svg-icon .path=${mdiVideoOffOutline}></ha-svg-icon>`;
  }

  static styles = css`
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--secondary-text-color);
      --mdc-icon-size: 40px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-camera-placeholder": HaCameraPlaceholder;
  }
}
