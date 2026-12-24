import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import { computeCssColor } from "../common/color/compute-color";
import { getContrastedColorHex } from "../common/color/rgb";
import { uid } from "../common/util/uid";
import "./ha-tooltip";

const MIN_WHITE_TEXT_CONTRAST = 4;

const labelTextColor = (color: string) =>
  getContrastedColorHex(color, MIN_WHITE_TEXT_CONTRAST);

/**
 * Returns CSS styles for a label's background & icon/text
 * @param color Label color defined in HEX format
 * @returns CSS styles
 */
export const getLabelColorStyle = (labelColor: string | undefined | null) => {
  const color = labelColor ? computeCssColor(labelColor) : undefined;
  return color
    ? `--ha-label-background-color: ${color};
       --primary-text-color: ${labelTextColor(labelColor!)};`
    : `--ha-label-background-color: rgba(var(--rgb-primary-text-color), 0.15);`;
};

@customElement("ha-label")
class HaLabel extends LitElement {
  @property({ type: Boolean, reflect: true }) dense = false;

  @property()
  public color?: string;

  @property({ attribute: "description" })
  public description?: string;

  private _elementId = "label-" + uid();

  public willUpdate(changedProps: PropertyValues<this>) {
    super.willUpdate(changedProps);
    if (!changedProps.has("color")) {
      return;
    }
    if (!this.color) {
      this.style.cssText = getLabelColorStyle(this.color);
      return;
    }
    const contrast = labelTextColor(this.color);
    this.style.cssText = `--ha-label-background-color: ${computeCssColor(this.color)};
      --ha-label-text-color: ${contrast};
      --ha-label-icon-color: ${contrast};`;
  }

  protected render(): TemplateResult {
    return html`
      <ha-tooltip
        .for=${this._elementId}
        .disabled=${!this.description?.trim()}
      >
        ${this.description}
      </ha-tooltip>
      <div class="container" .id=${this._elementId}>
        <span class="content">
          <slot name="icon"></slot>
          <span class="label-content">
            <slot></slot>
          </span>
        </span>
      </div>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        :host {
          --ha-label-text-color: var(--primary-text-color);
          --ha-label-icon-color: var(--primary-text-color);
          --ha-label-background-opacity: 1;
          border: 1px solid var(--outline-color);
          position: relative;
          box-sizing: border-box;
          display: inline-flex;
          flex-direction: row;
          align-items: center;
          font-size: var(--ha-font-size-s);
          font-weight: var(--ha-font-weight-medium);
          line-height: var(--ha-line-height-condensed);
          letter-spacing: 0.1px;
          height: 32px;
          --ha-label-border-radius: var(--ha-border-radius-xl);
          border-radius: var(--ha-label-border-radius);
          color: var(--ha-label-text-color);
          --mdc-icon-size: 12px;
          text-wrap: nowrap;
        }
        .content > * {
          position: relative;
          display: inline-flex;
          flex-direction: row;
          align-items: center;
        }
        :host:before {
          position: absolute;
          content: "";
          inset: 0;
          /* The pseudo-element sits inside the 1px border, so match the
             padding box's radius; inheriting the outer radius leaves
             see-through gaps at the corners. */
          border-radius: calc(var(--ha-label-border-radius) - 1px);
          background-color: var(--ha-label-background-color);
          opacity: var(--ha-label-background-opacity);
        }
        ::slotted([slot="icon"]) {
          margin-right: 8px;
          margin-left: -8px;
          margin-inline-start: -8px;
          margin-inline-end: 8px;
          display: flex;
        }

        .container {
          display: flex;
          align-items: center;
          position: relative;
          height: 100%;
          padding: 0 16px;
        }

        span {
          display: inline-flex;
        }

        .label-content {
          display: contents;
        }

        :host([dense]) {
          height: 20px;
          --ha-label-border-radius: var(--ha-border-radius-md);
        }
        :host([dense]) .container {
          padding: 0 12px;
        }
        :host([dense]) ::slotted([slot="icon"]) {
          margin-right: 4px;
          margin-left: -4px;
          margin-inline-start: -4px;
          margin-inline-end: 4px;
        }

        :host(.text-ellipsis) {
          max-width: 100%;
          min-width: 0;
        }
        :host(.text-ellipsis) .container {
          min-width: 0;
          overflow: hidden;
        }
        :host(.text-ellipsis) span.content {
          display: flex;
          width: 100%;
          min-width: 0;
        }
        :host(.text-ellipsis) .label-content {
          display: block;
          flex: 1;
          min-width: 0;
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-label": HaLabel;
  }
}
