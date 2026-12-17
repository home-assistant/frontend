import type { SVGTemplateResult } from "lit";
import { css, LitElement, nothing, svg } from "lit";
import { customElement, property } from "lit/decorators";

/**
 * @element ha-svg-icon
 *
 * @cssprop --icon-primary-opacity - Opacity of the primary path. Defaults to `1`.
 * @cssprop --icon-secondary-opacity - Opacity of the secondary path. Defaults to `0.5`.
 * @cssprop --icon-primary-opactity - Deprecated, misspelled. Use `--icon-primary-opacity`. Still read as a fallback.
 * @cssprop --icon-secondary-opactity - Deprecated, misspelled. Use `--icon-secondary-opacity`. Still read as a fallback.
 */
@customElement("ha-svg-icon")
export class HaSvgIcon extends LitElement {
  @property() public path?: string;

  @property({ attribute: false }) public secondaryPath?: string;

  @property({ attribute: false }) public viewBox?: string;

  protected render(): SVGTemplateResult {
    return svg`
    <svg
      viewBox=${this.viewBox || "0 0 24 24"}
      preserveAspectRatio="xMidYMid meet"
      focusable="false"
      role="img"
      aria-hidden="true"
    >
      <g>
        ${
          this.path
            ? svg`<path class="primary-path" d=${this.path}></path>`
            : nothing
        }
        ${
          this.secondaryPath
            ? svg`<path class="secondary-path" d=${this.secondaryPath}></path>`
            : nothing
        }
      </g>
    </svg>`;
  }

  static styles = css`
    :host {
      display: var(--ha-icon-display, inline-flex);
      align-items: center;
      justify-content: center;
      position: relative;
      vertical-align: middle;
      fill: var(--icon-primary-color, currentcolor);
      width: var(--mdc-icon-size, 24px);
      height: var(--mdc-icon-size, 24px);
    }
    svg {
      width: 100%;
      height: 100%;
      pointer-events: none;
      display: block;
    }
    path.primary-path {
      opacity: var(--icon-primary-opacity, var(--icon-primary-opactity, 1));
    }
    path.secondary-path {
      fill: var(--icon-secondary-color, currentcolor);
      opacity: var(
        --icon-secondary-opacity,
        var(--icon-secondary-opactity, 0.5)
      );
    }
  `;
}
declare global {
  interface HTMLElementTagNameMap {
    "ha-svg-icon": HaSvgIcon;
  }
}
