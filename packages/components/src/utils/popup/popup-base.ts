import {
  autoUpdate,
  computePosition,
  flip,
  hide,
  limitShift,
  offset,
  type Placement,
  shift,
  type SideObject,
  size,
} from "@floating-ui/dom";
import {
  css,
  type CSSResultGroup,
  html,
  LitElement,
  nothing,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { property, query } from "lit/decorators.js";
import { containsComposed } from "../element/focus";
import { listen } from "../element/listen";

const supportsPopover =
  typeof HTMLElement !== "undefined" &&
  Object.prototype.hasOwnProperty.call(HTMLElement.prototype, "popover");

// Open popups, newest last, so Escape closes only the topmost one. Kept on
// window, so scoped copies of the library on one page share it.
const popupRegistry = (typeof window === "undefined" ? {} : window) as Record<
  symbol,
  PopupBase[]
>;
const OPEN_POPUPS = Symbol.for("hac-open-popups");
popupRegistry[OPEN_POPUPS] ??= [];
const openPopups = popupRegistry[OPEN_POPUPS];

const VIEWPORT_PADDING = 8;

/**
 * Why a popup closed. `programmatic` covers `hide()`, setting `open`,
 * `disabled` and the anchor going away.
 */
export type PopupHideReason =
  | "anchor-click"
  | "click-outside"
  | "escape-key"
  | "focus-out"
  | "mouse-leave"
  | "programmatic";

export interface PopupHideDetail {
  reason: PopupHideReason;
}

const SIDES = ["top", "right", "bottom", "left"] as const;

// Distance to keep from each viewport edge: the padding plus the safe area,
// like a notch or the Android navigation bar, which flip, shift and size
// otherwise ignore
const edgePadding = (body: HTMLElement): SideObject => {
  const styles = getComputedStyle(body);
  const padding = {} as SideObject;
  for (const side of SIDES) {
    padding[side] =
      VIEWPORT_PADDING +
      (parseFloat(styles.getPropertyValue(`--_safe-area-${side}`)) || 0);
  }
  return padding;
};

/**
 * Base of floating elements like hac-popover: finds the anchor by id, shows
 * the body in the top layer where the Popover API exists (fixed positioning
 * otherwise), positions it with floating-ui and closes it with Escape or a
 * press outside. Events are named after the element, like
 * `hac-popover-show`, so a listener further out can tell them apart from
 * those of a dialog or menu around it.
 */
export abstract class PopupBase extends LitElement {
  /** The id of the anchor element, in the same root as the popup. */
  @property() public for?: string;

  /** Whether the popup is shown. */
  @property({ type: Boolean, reflect: true }) public open = false;

  /**
   * Preferred placement relative to the anchor: `top`, `right`, `bottom` or
   * `left`, optionally followed by `-start` or `-end`. Flips to the other
   * side when there is no room.
   */
  @property({ reflect: true }) public placement: Placement = "top";

  /** Distance from the anchor in pixels. */
  @property({ type: Number }) public distance = 8;

  /** Offset along the anchor in pixels. */
  @property({ type: Number }) public skidding = 0;

  /** Prevents the popup from opening. */
  @property({ type: Boolean, reflect: true }) public disabled = false;

  @query(".body", true) protected body?: HTMLElement;

  protected anchor: HTMLElement | null = null;

  /** Prefix of the events, usually the tag name. */
  protected abstract readonly eventPrefix: string;

  // Whether the body is shown. `open` can briefly differ while a show or hide
  // event is being cancelled.
  private _shown = false;

  private _hideReason?: PopupHideReason;

  private _insidePress?: Event;

  private _detachAnchor: (() => void)[] = [];

  private _detachDocument: (() => void)[] = [];

  private _detachRoot: (() => void)[] = [];

  private _stopAutoUpdate?: () => void;

  public show(): void {
    this.open = true;
  }

  public hide(): void {
    this.open = false;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    // A parent may render a new anchor with the same id. Capture listeners on
    // the root run before the anchor's own, so they can bind the new one in
    // time for the event.
    const root = this.getRootNode();
    this._detachRoot = [
      listen(root, "click", this._refreshAnchor, true),
      listen(root, "pointerover", this._refreshAnchor, true),
      listen(root, "focusin", this._refreshAnchor, true),
      listen(this, "pointerdown", this._markInsidePress, true),
    ];
    if (this.hasUpdated) {
      this._resolveAnchor();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._detachRoot.forEach((detach) => detach());
    this._detachRoot = [];
    this._setAnchor(null);
    this._teardownOpen();
  }

  protected updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    // Also retry while the anchor is missing, as it may render after the popup
    if (changedProps.has("for") || (this.for && !this.anchor?.isConnected)) {
      this._resolveAnchor();
    }
    if (changedProps.has("disabled") && this.disabled && this.open) {
      this.open = false;
    }
    if (changedProps.has("open")) {
      this._syncOpen();
    }
    if (
      this._shown &&
      (changedProps.has("placement") ||
        changedProps.has("distance") ||
        changedProps.has("skidding"))
    ) {
      this._reposition();
    }
  }

  /**
   * Adds the listeners that open and close the popup to the anchor. Returns
   * the functions that remove them again.
   */
  protected abstract attachAnchor(anchor: HTMLElement): (() => void)[];

  /** Called after the anchor changed, to update its ARIA attributes. */
  protected anchorChanged(
    _anchor: HTMLElement | null,
    _oldAnchor: HTMLElement | null
  ): void {
    // Does nothing by default
  }

  /** Closes the popup and passes the reason to the hide events. */
  protected close(reason: PopupHideReason): void {
    if (this.open) {
      this._hideReason = reason;
      this.open = false;
    }
  }

  /** Closes the popup on Escape. Subclasses may also move focus. */
  protected handleEscape(): void {
    this.close("escape-key");
  }

  protected renderBody(): TemplateResult {
    return html`<slot></slot>`;
  }

  protected render(): TemplateResult {
    return html`<div
      part="body base"
      class="body"
      popover=${supportsPopover ? "manual" : nothing}
      ?hidden=${!this.open}
    >
      ${this.renderBody()}
    </div>`;
  }

  private _resolveAnchor(): void {
    // A popup outside the document has an element as its root, which can't
    // look up ids
    const root = this.getRootNode();
    const anchor =
      this.for && (root instanceof Document || root instanceof ShadowRoot)
        ? root.getElementById(this.for)
        : null;
    if (anchor !== this.anchor) {
      this._setAnchor(anchor);
    }
  }

  private _setAnchor(anchor: HTMLElement | null): void {
    const oldAnchor = this.anchor;
    this._detachAnchor.forEach((detach) => detach());
    this.anchor = anchor;
    this._detachAnchor = anchor
      ? [
          ...this.attachAnchor(anchor),
          listen(anchor, "pointerdown", this._markInsidePress, true),
        ]
      : [];
    this.anchorChanged(anchor, oldAnchor);
    if (!anchor && this.open) {
      this.open = false;
    }
    if (anchor && this._shown) {
      this._startAutoUpdate();
    }
  }

  // Runs a show or hide when `open` and the shown state differ. A cancelled
  // event resets `open`, which then matches again and runs nothing.
  private _syncOpen(): void {
    const reason = this._hideReason ?? "programmatic";
    this._hideReason = undefined;
    if (this.open === this._shown) {
      return;
    }
    if (this.open) {
      if (!this.anchor?.isConnected) {
        this._resolveAnchor();
      }
      if (this.disabled || !this.anchor) {
        this.open = false;
        return;
      }
      const canceled = this._fire("show", true);
      if (canceled) {
        this.open = false;
        return;
      }
      this._showBody();
      this._fire("after-show");
      return;
    }
    const detail: PopupHideDetail = { reason };
    const canceled = this._fire("hide", true, detail);
    if (canceled) {
      this.open = true;
      return;
    }
    this._teardownOpen();
    this._fire("after-hide", false, detail);
  }

  private _showBody(): void {
    const body = this.body;
    if (!body) {
      return;
    }
    this._shown = true;
    if (supportsPopover && !body.matches(":popover-open")) {
      body.showPopover();
    }
    openPopups.push(this);
    this._detachDocument = [
      // Capture phase on window, so Escape closes the popup before a dialog
      // around it sees the key
      listen(window, "keydown", this._handleKeyDown, true),
      listen(document, "pointerdown", this._handlePointerDown, true),
    ];
    this._startAutoUpdate();
  }

  private _startAutoUpdate(): void {
    this._stopAutoUpdate?.();
    const body = this.body;
    this._stopAutoUpdate =
      this.anchor && body
        ? autoUpdate(this.anchor, body, () => this._reposition())
        : undefined;
  }

  private _teardownOpen(): void {
    if (!this._shown) {
      return;
    }
    this._shown = false;
    this._detachDocument.forEach((detach) => detach());
    this._detachDocument = [];
    this._stopAutoUpdate?.();
    this._stopAutoUpdate = undefined;
    const index = openPopups.indexOf(this);
    if (index !== -1) {
      openPopups.splice(index, 1);
    }
    const body = this.body;
    if (supportsPopover && body?.matches(":popover-open")) {
      body.hidePopover();
    }
  }

  private async _reposition(): Promise<void> {
    // autoUpdate's ResizeObserver also fires when the anchor leaves the DOM,
    // so rebind to a replacement here, or close when there is none
    if (this.anchor && !this.anchor.isConnected) {
      this._refreshAnchor();
      return;
    }
    const anchor = this.anchor;
    const body = this.body;
    if (!anchor || !body || !this._shown) {
      return;
    }
    const padding = edgePadding(body);
    const position = await computePosition(anchor, body, {
      strategy: "fixed",
      placement: this.placement,
      middleware: [
        offset({ mainAxis: this.distance, crossAxis: this.skidding }),
        flip({ padding }),
        // Keeps it at the anchor, not at the edge of the screen
        shift({ padding, limiter: limitShift() }),
        size({
          padding,
          apply: ({ availableWidth, availableHeight }) => {
            body.style.setProperty(
              "--available-width",
              `${Math.max(0, availableWidth)}px`
            );
            body.style.setProperty(
              "--available-height",
              `${Math.max(0, availableHeight)}px`
            );
          },
        }),
        // The top layer isn't clipped by scrolling containers, so hide it
        // while its anchor is scrolled out of view
        hide(),
      ],
    });
    const { x, y, placement, middlewareData } = position;
    body.style.left = `${x}px`;
    body.style.top = `${y}px`;
    body.style.visibility = middlewareData.hide?.referenceHidden
      ? "hidden"
      : "";
    body.dataset.placement = placement;
  }

  private _refreshAnchor = (): void => {
    if (this.for && !this.anchor?.isConnected) {
      this._resolveAnchor();
    }
  };

  private _handleKeyDown = (ev: KeyboardEvent): void => {
    if (
      ev.key !== "Escape" ||
      ev.isComposing ||
      openPopups[openPopups.length - 1] !== this
    ) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    this.handleEscape();
  };

  private _markInsidePress = (ev: PointerEvent): void => {
    this._insidePress = ev;
  };

  private _handlePointerDown = (ev: PointerEvent): void => {
    const path = ev.composedPath();
    if (path.includes(this) || (this.anchor && path.includes(this.anchor))) {
      return;
    }
    // In a closed shadow root the path stops at its host. The popup's and
    // anchor's own listeners see the press later, so decide after them.
    const target = ev.target as Node | null;
    if (target && containsComposed(target, this)) {
      setTimeout(() => {
        if (this._insidePress !== ev) {
          this.close("click-outside");
        }
      });
      return;
    }
    this.close("click-outside");
  };

  // Returns whether a listener canceled the event
  private _fire(
    type: string,
    cancelable = false,
    detail: PopupHideDetail | null = null
  ): boolean {
    return !this.dispatchEvent(
      new CustomEvent(`${this.eventPrefix}-${type}`, {
        bubbles: true,
        composed: true,
        cancelable,
        detail,
      })
    );
  }

  static styles: CSSResultGroup = css`
    :host {
      display: contents;
      /* Home Assistant's insets include the companion app's */
      --_safe-area-top: var(
        --safe-area-inset-top,
        env(safe-area-inset-top, 0px)
      );
      --_safe-area-right: var(
        --safe-area-inset-right,
        env(safe-area-inset-right, 0px)
      );
      --_safe-area-bottom: var(
        --safe-area-inset-bottom,
        env(safe-area-inset-bottom, 0px)
      );
      --_safe-area-left: var(
        --safe-area-inset-left,
        env(safe-area-inset-left, 0px)
      );
    }

    .body {
      position: fixed;
      inset: auto;
      left: 0;
      top: 0;
      z-index: 1000;
      box-sizing: border-box;
      width: max-content;
      max-width: var(--available-width, 100vw);
      margin: 0;
      border: 0;
      overflow: visible;
    }

    .body[hidden] {
      display: none;
    }
  `;
}
