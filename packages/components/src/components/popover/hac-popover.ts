import type { Placement } from "@floating-ui/dom";
import { css, type PropertyValues } from "lit";
import { property } from "lit/decorators.js";
import { containsComposed, deepActiveElement } from "../../utils/element/focus";
import { setAriaExpanded } from "../../utils/element/aria";
import { listen } from "../../utils/element/listen";
import { PopupBase, type PopupHideDetail } from "../../utils/popup/popup-base";

/** Tag name of the element. */
export const TAG_NAME = "hac-popover";

/**
 * Works like a disclosure: the anchor gets `aria-expanded`, and focus stays on
 * the anchor when the popover opens.
 *
 * - Set `for` to the id of a `<button>`, or of a button component that
 *   passes the `ariaExpanded` property on to its inner button.
 * - Place the popover right after its anchor, so Tab and screen readers move
 *   from the anchor into the content.
 * - Give an icon-only anchor a name, like `aria-label="About logging in"`.
 * - Keep it to a few links or buttons. Tab moves on past the last one and
 *   closes the popover, so use a dialog for forms and other tasks.
 * - Not a tooltip: it doesn't open on focus and isn't announced as a
 *   description, so don't use it to label an icon.
 * - With `trigger="manual"` the parent opens it, like a picker. The parent
 *   then adds the roles and keys, like `role="combobox"` and arrow keys.
 *
 * @element hac-popover
 *
 * @summary
 * Panel opened from a button for content people read or interact with, like
 * help text with links.
 *
 * @slot - The popover's content.
 *
 * @csspart body - The popover's container.
 *
 * @cssprop {<color>} --hac-popover-background-color - Background of the popover.
 * @cssprop {<length>} [--hac-popover-max-width=280px] - Maximum width.
 * @cssprop {<length>} [--hac-popover-max-height=360px] - Maximum height.
 * @cssprop --hac-popover-box-shadow - Shadow of the popover.
 * @cssprop --hac-popover-border - Border shorthand. Set to `none` to remove it.
 * @cssprop {<length>} [--hac-popover-border-radius=24px] - Corner radius.
 * @cssprop [--hac-popover-padding=16px] - Padding around the content.
 *
 * @fires hac-popover-show - The popover is about to open. Cancelable.
 * @fires hac-popover-after-show - The popover opened.
 * @fires hac-popover-hide - The popover is about to close. Cancelable. `detail.reason` says why.
 * @fires hac-popover-after-hide - The popover closed. `detail.reason` says why.
 */
export class HacPopover extends PopupBase {
  /**
   * What opens the popover. `hover` also opens it while a mouse rests on the
   * anchor; a click still works, for touch and keyboard. `manual` leaves it to
   * `show()`, `hide()` and `open`.
   */
  @property() public trigger: "click" | "hover" | "manual" = "click";

  /**
   * Preferred placement relative to the anchor: `top`, `right`, `bottom` or
   * `left`, optionally followed by `-start` or `-end`. Flips to the other
   * side when there is no room.
   */
  @property({ reflect: true }) public placement: Placement = "bottom-start";

  protected readonly eventPrefix = TAG_NAME;

  private _pinned = false;

  private _timer?: number;

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._timer);
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (changedProps.has("open")) {
      if (this.anchor) {
        setAriaExpanded(this.anchor, this.open);
      }
    }
  }

  protected updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    // A cancelled hide has set `open` back by now, so it stays pinned
    if (changedProps.has("open") && !this.open) {
      this._pinned = false;
    }
  }

  protected anchorChanged(
    anchor: HTMLElement | null,
    oldAnchor: HTMLElement | null
  ): void {
    if (oldAnchor && oldAnchor !== anchor) {
      setAriaExpanded(oldAnchor, null);
    }
    if (anchor) {
      setAriaExpanded(anchor, this.open);
    }
  }

  protected attachAnchor(anchor: HTMLElement): (() => void)[] {
    return [
      listen(anchor, "click", this._handleClick),
      listen(anchor, "pointerenter", this._handleEnter),
      listen(anchor, "pointerleave", this._handleLeave),
      listen(anchor, "focusout", this._handleFocusOut),
      listen(this, "pointerenter", this._handleEnter),
      listen(this, "pointerleave", this._handleLeave),
      listen(this, "focusout", this._handleFocusOut),
    ];
  }

  protected async handleEscape(): Promise<void> {
    const focusInside = this._focusInside();
    this.close("escape-key");
    await this.updateComplete;
    // A listener may have cancelled the hide
    if (focusInside && !this.open) {
      this.anchor?.focus();
    }
  }

  private _focusInside(): boolean {
    const root = this.getRootNode();
    const active = deepActiveElement(
      root instanceof ShadowRoot ? root : document
    );
    return (
      containsComposed(this, active) ||
      (this.anchor ? containsComposed(this.anchor, active) : false)
    );
  }

  private _opensOnClick(): boolean {
    return this.trigger !== "manual";
  }

  private _handleClick = (): void => {
    if (!this._opensOnClick()) {
      return;
    }
    clearTimeout(this._timer);
    // Only hover opens it unpinned; a click then pins it instead of closing
    if (this.open && (this._pinned || this.trigger !== "hover")) {
      this.close("anchor-click");
      return;
    }
    this._pinned = true;
    this.open = true;
  };

  private _handleEnter = (ev: PointerEvent): void => {
    if (ev.pointerType !== "mouse" || this.trigger !== "hover") {
      return;
    }
    clearTimeout(this._timer);
    if (!this.open) {
      this._timer = window.setTimeout(() => {
        // The trigger may have changed while waiting
        if (this.trigger === "hover") {
          this.open = true;
        }
      }, 150);
    }
  };

  private _handleLeave = (ev: PointerEvent): void => {
    if (
      ev.pointerType !== "mouse" ||
      this.trigger !== "hover" ||
      this._pinned
    ) {
      return;
    }
    clearTimeout(this._timer);
    this._timer = window.setTimeout(() => {
      // Keyboard users may have moved into the content; focusout closes it
      if (this.trigger === "hover" && !this._focusInside()) {
        this.close("mouse-leave");
      }
    }, 150);
  };

  private _handleFocusOut = (ev: FocusEvent): void => {
    const next = ev.relatedTarget as Node | null;
    if (!this.open || !next) {
      return;
    }
    const insideAnchor = this.anchor
      ? containsComposed(this.anchor, next)
      : false;
    const insidePopover = containsComposed(this, next);
    if (!insideAnchor && !insidePopover) {
      this.close("focus-out");
    }
  };

  static styles = [
    PopupBase.styles,
    css`
      .body {
        max-width: min(
          var(--hac-popover-max-width, 280px),
          var(--available-width, 100vw)
        );
        max-height: min(
          var(--hac-popover-max-height, 360px),
          var(--available-height, 100vh)
        );
        overflow: auto;
        padding: var(--hac-popover-padding, var(--ha-space-4, 16px));
        border: var(
          --hac-popover-border,
          1px solid var(--ha-color-border-neutral-quiet, rgba(0, 0, 0, 0.12))
        );
        border-radius: var(
          --hac-popover-border-radius,
          var(--ha-border-radius-3xl, 24px)
        );
        background-color: var(
          --hac-popover-background-color,
          var(--ha-color-surface-default, #fff)
        );
        color: var(--ha-color-text-primary, #141414);
        box-shadow: var(
          --hac-popover-box-shadow,
          0 8px 28px rgba(0, 0, 0, 0.18)
        );
        font-family: var(--ha-font-family-body, inherit);
        font-size: var(--ha-font-size-m, 14px);
        line-height: 1.45;
        overflow-wrap: anywhere;
        animation: hac-popover-in 160ms ease;
      }

      @keyframes hac-popover-in {
        from {
          opacity: 0;
          transform: translateY(4px);
        }
      }

      /* min() needs Chrome 79; without it the whole max-width is dropped */
      @supports not (max-width: min(1px, 2px)) {
        .body {
          max-width: var(--hac-popover-max-width, 280px);
          max-height: var(--available-height, 100vh);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .body {
          animation: none;
        }
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hac-popover": HacPopover;
  }

  interface HTMLElementEventMap {
    "hac-popover-show": CustomEvent<null>;
    "hac-popover-after-show": CustomEvent<null>;
    "hac-popover-hide": CustomEvent<PopupHideDetail>;
    "hac-popover-after-hide": CustomEvent<PopupHideDetail>;
  }
}
