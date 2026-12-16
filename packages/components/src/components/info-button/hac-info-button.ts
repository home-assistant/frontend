import type { Placement } from "@floating-ui/dom";
import { css, html, LitElement, type PropertyValues } from "lit";
import { property, query } from "lit/decorators.js";
import { infoOutlinePath } from "../../icons/info-outline";
import type { HacPopover } from "../popover/hac-popover";
// lit-analyzer's no-missing-import needs a value import. It doesn't register
// the element: global.ts and scoped.ts do.
import "../popover/hac-popover";

/** Tag name of the element. */
export const TAG_NAME = "hac-info-button";

/**
 * Brings the button and the `hac-popover` in one shadow root, so the popover
 * follows its button for Tab and screen readers, and `aria-expanded` is on
 * the button itself.
 *
 * - Name the button with `accessible-label`, like "About logging in". With
 *   several on one page, include what it is about, so the names in a screen
 *   reader's list of buttons stay apart.
 * - The icon is decoration: the name always comes from `accessible-label`.
 * - Keep the content to text and a few links, like for `hac-popover`.
 *
 * @element hac-info-button
 *
 * @summary
 * Icon button that opens help text, which can contain links, in a popover.
 *
 * @slot - The popover's content.
 * @slot icon - Replaces the (i) icon, like with a question mark.
 *
 * @csspart button - The `button` element.
 * @csspart popover - The `hac-popover` element.
 * @csspart popover-body - The popover's container.
 *
 * @cssprop {<length>} [--hac-info-button-size=28px] - Width and height of the button.
 * @cssprop {<length>} [--hac-info-button-icon-size=18px] - Width and height of the icon.
 * @cssprop {<length>} [--hac-info-button-border-radius=12px] - Corner radius of the button.
 * @cssprop {<color>} --hac-info-button-color - Color of the icon.
 * @cssprop {<color>} --hac-info-button-hover-color - Color of the icon on hover and while open.
 * @cssprop {<color>} --hac-info-button-hover-background - Background on hover and while open.
 *
 * @fires hac-popover-show - The popover is about to open. Cancelable.
 * @fires hac-popover-after-show - The popover opened.
 * @fires hac-popover-hide - The popover is about to close. Cancelable. `detail.reason` says why.
 * @fires hac-popover-after-hide - The popover closed. `detail.reason` says why.
 */
export class HacInfoButton extends LitElement {
  /** Accessible name of the button. Defaults to "More info". */
  @property({ attribute: "accessible-label" })
  public accessibleLabel?: string;

  /**
   * What opens the popover. `hover` also opens it while a mouse rests on the
   * button; a click pins it, for touch and keyboard. `click` only opens it
   * on a click.
   */
  @property() public trigger: "click" | "hover" = "hover";

  /**
   * Preferred placement of the popover: `top`, `right`, `bottom` or `left`,
   * optionally followed by `-start` or `-end`. Flips to the other side when
   * there is no room.
   */
  @property({ reflect: true }) public placement: Placement = "bottom-start";

  /**
   * Whether the popover is shown. Reads and sets the popover's own state, and
   * the attribute follows it once the popover has opened or closed.
   */
  @property({ type: Boolean })
  public get open(): boolean {
    return this._popover?.open ?? this._openOnRender;
  }

  public set open(value: boolean) {
    if (!this._popover) {
      this._openOnRender = value;
      return;
    }
    this._popover.open = value;
    // Once the popover has handled it, as a listener may have cancelled it
    this._popover.updateComplete.then(this._reflectOpen);
  }

  /** Disables the button, so the popover can't open. */
  @property({ type: Boolean, reflect: true }) public disabled = false;

  @query("button", true) private _button?: HTMLButtonElement;

  @query("hac-popover") private _popover?: HacPopover;

  private _openOnRender = false;

  /** Name used without `accessibleLabel`. Subclasses can translate it. */
  protected defaultLabel(): string {
    return "More info";
  }

  public show(): void {
    this.open = true;
  }

  public hide(): void {
    this.open = false;
  }

  // The popover closes without events when it leaves the document
  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this.hasUpdated) {
      this.removeAttribute("open");
    }
  }

  /** Focuses the button. */
  public focus(options?: FocusOptions): void {
    this._button?.focus(options);
  }

  protected render() {
    return html`
      <button
        id="button"
        part="button"
        type="button"
        aria-label=${this.accessibleLabel || this.defaultLabel()}
        ?disabled=${this.disabled}
      >
        <slot name="icon">
          <svg
            class="icon"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
          >
            <path d=${infoOutlinePath}></path>
          </svg>
        </slot>
      </button>
      <hac-popover
        part="popover"
        exportparts="body:popover-body"
        for="button"
        .trigger=${this.trigger}
        .placement=${this.placement}
        .disabled=${this.disabled}
        @hac-popover-after-show=${this._reflectOpen}
        @hac-popover-after-hide=${this._reflectOpen}
      >
        <slot></slot>
      </hac-popover>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>): void {
    super.firstUpdated(changedProps);
    this.open = this._openOnRender;
  }

  private _reflectOpen = (): void => {
    this.toggleAttribute("open", this.open);
  };

  static styles = css`
    :host {
      display: inline-flex;
      vertical-align: middle;
    }

    :host([hidden]) {
      display: none !important;
    }

    button {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: var(--hac-info-button-size, 28px);
      height: var(--hac-info-button-size, 28px);
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: var(
        --hac-info-button-border-radius,
        var(--ha-border-radius-lg, 12px)
      );
      background: none;
      color: var(
        --hac-info-button-color,
        var(--secondary-text-color, var(--ha-color-text-secondary, #5e5e5e))
      );
      font: inherit;
      cursor: pointer;
    }

    /* A tint of the icon color shows on light and dark backgrounds alike, like
       ha-icon-button. Without color-mix it stays transparent. */
    button[aria-expanded="true"] {
      background-color: var(
        --hac-info-button-hover-background,
        color-mix(in srgb, currentColor 10%, transparent)
      );
      color: var(
        --hac-info-button-hover-color,
        var(--primary-text-color, var(--ha-color-text-primary, #141414))
      );
    }

    @media (hover: hover) {
      button:hover:not(:disabled) {
        background-color: var(
          --hac-info-button-hover-background,
          color-mix(in srgb, currentColor 10%, transparent)
        );
        color: var(
          --hac-info-button-hover-color,
          var(--primary-text-color, var(--ha-color-text-primary, #141414))
        );
      }
    }

    button:focus-visible {
      outline: 2px solid
        var(--primary-color, var(--ha-color-border-primary-loud, #009ac7));
      outline-offset: -2px;
    }

    button:disabled {
      color: var(--ha-color-text-disabled, #8a8a8a);
      cursor: default;
    }

    .icon,
    slot[name="icon"]::slotted(*) {
      flex: none;
      width: var(--hac-info-button-icon-size, 18px);
      height: var(--hac-info-button-icon-size, 18px);
    }

    .icon {
      fill: currentColor;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hac-info-button": HacInfoButton;
  }
}
