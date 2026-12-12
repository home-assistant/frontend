import Tooltip from "@home-assistant/webawesome/dist/components/tooltip/tooltip";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css } from "lit";
import { customElement, property } from "lit/decorators";

@customElement("ha-tooltip")
export class HaTooltip extends Tooltip {
  /** The amount of time to wait before showing the tooltip when the user mouses in. */
  @property({ attribute: "show-delay", type: Number }) showDelay = 350;

  /** The amount of time to wait before hiding the tooltip when the user mouses out.. */
  @property({ attribute: "hide-delay", type: Number }) hideDelay = 150;

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("open") && this.open) {
      this._fitWidth();
    }
  }

  /**
   * Narrows the tooltip to its longest line. A box of wrapped text takes its
   * maximum width, which leaves empty space next to the text.
   */
  private async _fitWidth(): Promise<void> {
    // the content is laid out once the popup is shown
    await this.popup.updateComplete;
    const body = this.body;
    body.style.width = "";
    if (!this.open || !body.offsetWidth) {
      return;
    }
    // only the lines of text - an element in the content can be as wide as the body
    const range = document.createRange();
    const walker = document.createTreeWalker(this, NodeFilter.SHOW_TEXT);
    let left = Infinity;
    let right = -Infinity;
    while (walker.nextNode()) {
      range.selectNodeContents(walker.currentNode);
      for (const rect of range.getClientRects()) {
        if (rect.width) {
          left = Math.min(left, rect.left);
          right = Math.max(right, rect.right);
        }
      }
    }
    if (right <= left) {
      return;
    }
    const style = getComputedStyle(body);
    const width = parseFloat(style.width);
    const edges =
      parseFloat(style.paddingLeft) +
      parseFloat(style.paddingRight) +
      parseFloat(style.borderLeftWidth) +
      parseFloat(style.borderRightWidth);
    const outerWidth = style.boxSizing === "border-box" ? width : width + edges;
    // the show animation can scale the popup, which scales the measured lines
    const scale = body.getBoundingClientRect().width / outerWidth;
    const spare = Math.floor(outerWidth - edges - (right - left) / scale);
    if (!Number.isFinite(spare) || spare < 1) {
      return;
    }
    const height = body.offsetHeight;
    body.style.width = `${width - spare}px`;
    if (body.offsetHeight > height || body.scrollWidth > body.clientWidth) {
      // content other than text needs the room, like an icon or a padded element
      body.style.width = "";
      return;
    }
    this.popup.reposition();
  }

  static get styles(): CSSResultGroup {
    return [
      Tooltip.styles,
      css`
        :host {
          --wa-tooltip-background-color: var(
            --ha-tooltip-background-color,
            var(--ha-color-surface-default)
          );
          --wa-tooltip-content-color: var(
            --ha-tooltip-text-color,
            var(--primary-text-color)
          );
          --wa-tooltip-font-family: var(
            --ha-tooltip-font-family,
            var(--ha-font-family-body)
          );
          --wa-tooltip-font-size: var(
            --ha-tooltip-font-size,
            var(--ha-font-size-m)
          );
          --wa-tooltip-font-weight: var(
            --ha-tooltip-font-weight,
            var(--ha-font-weight-medium)
          );
          --wa-tooltip-line-height: var(
            --ha-tooltip-line-height,
            var(--ha-line-height-condensed)
          );
          --wa-tooltip-padding: var(--ha-tooltip-padding, var(--ha-space-2));
          --wa-tooltip-border-radius: var(
            --ha-tooltip-border-radius,
            var(--ha-border-radius-md)
          );
          --wa-tooltip-arrow-size: var(--ha-tooltip-arrow-size, 0px);
          --wa-tooltip-border-width: 0px;
          --wa-z-index-tooltip: 1000;
        }

        .tooltip::part(popup) {
          animation-duration: var(--ha-tooltip-animation-duration, 0s);
        }

        .body {
          box-shadow: var(--ha-tooltip-box-shadow, var(--ha-box-shadow-m));
          text-align: center;
          text-wrap: balance;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-tooltip": HaTooltip;
  }
}
