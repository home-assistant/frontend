import "@home-assistant/webawesome/dist/components/divider/divider";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import {
  customElement,
  eventOptions,
  property,
  query,
  state,
} from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { consume } from "../common/decorators/consume";
import { deepActiveElement } from "../common/dom/deep-active-element";
import type { HASSDomEvent } from "../common/dom/fire_event";
import { fireEvent } from "../common/dom/fire_event";
import { internationalizationContext } from "../data/context";
import "./ha-dropdown";
import type { HaDropdown, HaDropdownSelectEvent } from "./ha-dropdown";
import "./ha-dropdown-item";
import "./ha-svg-icon";

/** An action shown in the resize handle's menu. */
export interface HaResizeMenuAction {
  action: string;
  label: string;
  iconPath: string;
  /** Keep the menu open after this item is selected, for repeated presses. */
  keepOpen?: boolean;
  /** Short keyboard hint shown at the end of the item on non-touch screens. */
  shortcut?: string;
}

/** An item or visual divider in the resize handle's menu. */
export type HaResizeMenuItem = HaResizeMenuAction | "divider";

const RESIZE_ANIMATION_MS = 150;

/**
 * Smoothly eases a resize value with cubic ease-out, jumping straight to `to`
 * when motion is reduced or the delta is below `epsilon`. Returns a cancel
 * callback while the animation is running, or `undefined` when it ran at once.
 */
export const animateResize = ({
  from,
  to,
  onFrame,
  onDone,
  duration = RESIZE_ANIMATION_MS,
  epsilon = 0.05,
}: {
  from: number;
  to: number;
  onFrame: (value: number) => void;
  onDone: (value: number) => void;
  duration?: number;
  epsilon?: number;
}): (() => void) | undefined => {
  if (
    Math.abs(to - from) < epsilon ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    onDone(to);
    return undefined;
  }

  let frame: number | undefined;
  const start = performance.now();

  const step = (now: number) => {
    const progress = Math.min(1, (now - start) / duration);
    if (progress < 1) {
      const eased = 1 - (1 - progress) ** 3;
      onFrame(from + (to - from) * eased);
      frame = requestAnimationFrame(step);
    } else {
      frame = undefined;
      onDone(to);
    }
  };

  frame = requestAnimationFrame(step);

  return () => {
    if (frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
    }
  };
};

const RESIZE_SLOP = 4;
const RESIZE_TOUCH_SLOP = 8;
const DOUBLE_CLICK_DELAY = 250;
const INTERACTIVE_SELECTOR =
  'button, a[href], input, select, textarea, [role="button"], ha-icon-button, ha-button';

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  rtl: boolean;
  slop: number;
  moved: boolean;
  cancelled: boolean;
  closesMenu: boolean;
}

/**
 * Standardised, accessible resize bar with drag, keyboard arrows, optional
 * double-click action, and a parameterised click/Enter/Space menu.
 *
 * `orientation` describes the bar itself (matching `aria-orientation`):
 * `"vertical"` is an upright bar moving left/right; `"horizontal"` is a flat
 * bar moving up/down.
 */
@customElement("ha-resize-handle")
export class HaResizeHandle extends LitElement {
  static shadowRootOptions = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  @property({ reflect: true })
  public orientation: "vertical" | "horizontal" = "vertical";

  @property({ reflect: true })
  public appearance: "subtle" | "divider" = "subtle";

  @property({ type: Boolean, reflect: true })
  public disabled = false;

  @property()
  public label?: string;

  @property({ type: Number, attribute: "value-now" })
  public valueNow?: number;

  @property({ type: Number, attribute: "value-min" })
  public valueMin?: number;

  @property({ type: Number, attribute: "value-max" })
  public valueMax?: number;

  @property({ attribute: false })
  public menuItems: HaResizeMenuItem[] = [];

  @property({ attribute: "double-click-action" })
  public doubleClickAction?: string;

  @property()
  public placement: HaDropdown["placement"] = "bottom-end";

  @property({ type: Boolean, attribute: "anchor-at-pointer" })
  public anchorAtPointer = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  @state() private _dragging = false;

  @state() private _menuRendered = false;

  @state() private _menuOpen = false;

  @query(".handle") private _handle?: HTMLElement;

  @query(".resize-anchor") private _anchor?: HTMLElement;

  @query("ha-dropdown.resize-menu") private _menu?: HaDropdown;

  private _drag?: DragState;

  private _pressed?: { mouse: boolean; clientX: number; clientY: number };

  private _pendingMenu?: number;

  private _repositionFrame?: number;

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._clearPendingMenu();
    if (this._repositionFrame !== undefined) {
      cancelAnimationFrame(this._repositionFrame);
      this._repositionFrame = undefined;
    }
    window.removeEventListener("keydown", this._escapeDrag, { capture: true });
    this._drag = undefined;
    this._dragging = false;
  }

  protected willUpdate(changedProps: PropertyValues<this>) {
    if (changedProps.has("disabled") && this.disabled) {
      this._menuOpen = false;
      this._dragging = false;
    }
  }

  protected updated(changedProps: PropertyValues<this>) {
    if (changedProps.has("disabled") && this.disabled) {
      this._clearPendingMenu();
      this._pressed = undefined;
      if (this._menu?.open) {
        this._menu.open = false;
      }
      if (this._drag) {
        const drag = this._drag;
        window.removeEventListener("keydown", this._escapeDrag, {
          capture: true,
        });
        this._drag = undefined;
        if (drag.moved && !drag.cancelled) {
          fireEvent(this, "resize-end", { cancelled: true });
        }
      }
      return;
    }
    if (this._menuOpen && changedProps.has("valueNow")) {
      this._scheduleMenuReposition();
    }
  }

  protected render() {
    const label =
      this.label ||
      this._i18n?.localize?.("ui.components.resize-handle.resize") ||
      "Resize";

    return html`
      <div
        part="handle"
        class="handle ${classMap({
          resizing: this._dragging,
          "menu-open": this._menuOpen,
        })}"
        role="separator"
        aria-orientation=${this.orientation}
        aria-label=${label}
        aria-valuemin=${ifDefined(this.valueMin)}
        aria-valuemax=${ifDefined(this.valueMax)}
        aria-valuenow=${ifDefined(this.valueNow)}
        tabindex=${ifDefined(this.disabled ? undefined : "0")}
        @pointerdown=${this._press}
        @pointermove=${this._move}
        @pointerup=${this._release}
        @pointercancel=${this._lost}
        @lostpointercapture=${this._lost}
        @click=${this._click}
        @dblclick=${this._dblclick}
        @keydown=${this._keyDown}
      >
        <span class="resize-anchor" aria-hidden="true"></span>
        <slot></slot>
      </div>
      ${
        this._menuRendered && this._hasMenu
          ? html`<ha-dropdown
              class="resize-menu"
              .placement=${this.placement}
              @keydown=${this._menuKeyDown}
              @wa-select=${this._menuSelect}
              @wa-after-hide=${this._menuHidden}
            >
              <slot name="menu-top"></slot>
              ${this.menuItems.map((item) =>
                item === "divider"
                  ? html`<wa-divider></wa-divider>`
                  : html`<ha-dropdown-item value=${item.action}>
                      <ha-svg-icon
                        slot="icon"
                        .path=${item.iconPath}
                      ></ha-svg-icon>
                      ${item.label}
                      ${
                        item.shortcut
                          ? html`<span
                              slot="details"
                              class="resize-shortcut"
                              aria-hidden="true"
                              >${item.shortcut}</span
                            >`
                          : nothing
                      }
                    </ha-dropdown-item>`
              )}
              <slot name="menu-bottom"></slot>
            </ha-dropdown>`
          : nothing
      }
    `;
  }

  private get _hasMenu(): boolean {
    return (
      this.menuItems.length > 0 ||
      this.querySelector('[slot="menu-top"], [slot="menu-bottom"]') !== null
    );
  }

  private _isSlottedControl(ev: Event): boolean {
    for (const node of ev.composedPath()) {
      if (node === this._handle || node === this) {
        return false;
      }
      if (node instanceof HTMLElement && node.matches(INTERACTIVE_SELECTOR)) {
        return true;
      }
    }
    return false;
  }

  private _clearPendingMenu() {
    if (this._pendingMenu !== undefined) {
      clearTimeout(this._pendingMenu);
      this._pendingMenu = undefined;
    }
    window.removeEventListener("pointerdown", this._cancelPendingOnOutside, {
      capture: true,
    });
  }

  private _cancelPendingOnOutside = (ev: PointerEvent) => {
    if (!ev.composedPath().includes(this)) {
      this._clearPendingMenu();
    }
  };

  private _press(ev: PointerEvent) {
    if (
      this.disabled ||
      this._drag ||
      (ev.pointerType === "mouse" && ev.button !== 0) ||
      this._isSlottedControl(ev)
    ) {
      return;
    }
    ev.preventDefault();
    this._pressed = undefined;
    this._clearPendingMenu();
    if (!this._handle) {
      return;
    }
    this._handle.setPointerCapture(ev.pointerId);
    window.addEventListener("keydown", this._escapeDrag, { capture: true });
    this._drag = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      rtl: getComputedStyle(this._handle).direction === "rtl",
      slop: ev.pointerType === "mouse" ? RESIZE_SLOP : RESIZE_TOUCH_SLOP,
      moved: false,
      cancelled: false,
      closesMenu: Boolean(this._menu?.open),
    };
  }

  private _move(ev: PointerEvent) {
    const drag = this._drag;
    if (!drag || drag.cancelled || ev.pointerId !== drag.pointerId) {
      return;
    }
    const delta =
      this.orientation === "horizontal"
        ? ev.clientY - drag.startY
        : ev.clientX - drag.startX;
    if (!drag.moved) {
      if (Math.abs(delta) < drag.slop) {
        return;
      }
      drag.moved = true;
      this._dragging = true;
      window.getSelection()?.removeAllRanges();
      fireEvent(this, "resize-start");
    }
    const inlineDelta =
      this.orientation === "horizontal" ? delta : delta * (drag.rtl ? -1 : 1);
    fireEvent(this, "resize-move", { delta, inlineDelta });
  }

  private _release(ev: PointerEvent) {
    const drag = this._drag;
    if (!drag || ev.pointerId !== drag.pointerId) {
      return;
    }
    window.removeEventListener("keydown", this._escapeDrag, { capture: true });
    this._drag = undefined;
    this._dragging = false;
    if (drag.cancelled) {
      return;
    }
    if (drag.moved) {
      fireEvent(this, "resize-end", { cancelled: false });
      return;
    }
    if (drag.closesMenu || !this._hasMenu) {
      return;
    }
    this._pressed = {
      mouse: ev.pointerType === "mouse",
      clientX: ev.clientX,
      clientY: ev.clientY,
    };
  }

  private _lost(ev: PointerEvent) {
    const drag = this._drag;
    if (!drag || drag.pointerId !== ev.pointerId) {
      return;
    }
    window.removeEventListener("keydown", this._escapeDrag, { capture: true });
    this._drag = undefined;
    this._dragging = false;
    if (drag.moved && !drag.cancelled) {
      fireEvent(this, "resize-end", { cancelled: true });
    }
  }

  private _escapeDrag = (ev: KeyboardEvent) => {
    const drag = this._drag;
    if (ev.key !== "Escape" || !drag) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    window.removeEventListener("keydown", this._escapeDrag, { capture: true });
    drag.cancelled = true;
    this._dragging = false;
    if (drag.moved) {
      fireEvent(this, "resize-end", { cancelled: true });
    }
  };

  private _click(ev: MouseEvent) {
    if (this.disabled || this._isSlottedControl(ev)) {
      return;
    }
    const pressed = this._pressed;
    this._pressed = undefined;
    if (!this._hasMenu) {
      return;
    }
    // A click with no press before it, such as a screen reader's, opens the
    // menu. One after a drag or a cancelled press came from the pointer
    if (!pressed) {
      if (ev.detail === 0) {
        this._clearPendingMenu();
        this._openMenu();
      }
      return;
    }
    this._clearPendingMenu();
    if (pressed.mouse && this.doubleClickAction) {
      window.addEventListener("pointerdown", this._cancelPendingOnOutside, {
        capture: true,
      });
      this._pendingMenu = window.setTimeout(() => {
        this._clearPendingMenu();
        this._openMenu(pressed.clientX, pressed.clientY);
      }, DOUBLE_CLICK_DELAY);
    } else {
      this._openMenu(pressed.clientX, pressed.clientY);
    }
  }

  private _dblclick(ev: MouseEvent) {
    if (
      this.disabled ||
      !this.doubleClickAction ||
      this._isSlottedControl(ev)
    ) {
      return;
    }
    this._clearPendingMenu();
    window.getSelection()?.removeAllRanges();
    fireEvent(this, "resize-action", { action: this.doubleClickAction });
  }

  private _fireStep(direction: -1 | 1, large: boolean) {
    const rtl =
      this.orientation !== "horizontal" &&
      this._handle !== undefined &&
      getComputedStyle(this._handle).direction === "rtl";
    fireEvent(this, "resize-step", {
      direction,
      inlineDirection: rtl ? ((direction * -1) as -1 | 1) : direction,
      large,
    });
  }

  private _keyDown(ev: KeyboardEvent) {
    if (this.disabled || this._isSlottedControl(ev)) {
      return;
    }
    const horizontal = this.orientation === "horizontal";
    if (
      (!horizontal && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) ||
      (horizontal && (ev.key === "ArrowUp" || ev.key === "ArrowDown"))
    ) {
      ev.preventDefault();
      this._fireStep(
        ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 1,
        ev.shiftKey
      );
    } else if (ev.key === "Home" || ev.key === "End") {
      ev.preventDefault();
      fireEvent(this, "resize-jump", {
        edge: ev.key === "Home" ? "start" : "end",
      });
    } else if ((ev.key === "Enter" || ev.key === " ") && this._hasMenu) {
      ev.preventDefault();
      this._openMenu();
    } else if (ev.key === "Escape") {
      fireEvent(this, "resize-cancel");
    }
  }

  // While open, IJKL (mirror of WASD) and arrows step live without breaking
  // standard ArrowUp/ArrowDown menu navigation, and 0 resets when available
  @eventOptions({ capture: true })
  private _menuKeyDown(ev: KeyboardEvent) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) {
      return;
    }
    const key = ev.key.toLowerCase();
    const horizontal = this.orientation === "horizontal";
    let direction: -1 | 1 | 0 = 0;

    if (!horizontal) {
      if (ev.key === "ArrowLeft" || key === "j") direction = -1;
      else if (ev.key === "ArrowRight" || key === "l") direction = 1;
    } else if ((ev.key === "ArrowUp" && ev.shiftKey) || key === "i") {
      direction = -1;
    } else if ((ev.key === "ArrowDown" && ev.shiftKey) || key === "k") {
      direction = 1;
    }

    if (direction !== 0) {
      ev.preventDefault();
      ev.stopPropagation();
      this._fireStep(
        direction,
        ev.shiftKey && key !== "arrowup" && key !== "arrowdown"
      );
      this._scheduleMenuReposition();
      return;
    }

    if (
      ev.key === "0" &&
      this.menuItems.some(
        (entry) => entry !== "divider" && entry.action === "reset"
      )
    ) {
      ev.preventDefault();
      ev.stopPropagation();
      if (this._menu) {
        this._menu.open = false;
      }
      fireEvent(this, "resize-action", { action: "reset" });
    }
  }

  private async _openMenu(clientX?: number, clientY?: number) {
    if (this.disabled || !this._hasMenu) {
      return;
    }
    if (!this._menuRendered) {
      this._menuRendered = true;
      await this.updateComplete;
    }
    if (this.disabled || !this._menu || !this._anchor) {
      return;
    }
    this._positionAnchor(this._anchor, clientX, clientY);
    this._menu.anchorElement = this._anchor;
    this._menuOpen = true;
    this._menu.open = true;
  }

  private _positionAnchor(
    anchor: HTMLElement,
    clientX?: number,
    clientY?: number
  ) {
    anchor.removeAttribute("style");
    if (!this.anchorAtPointer || !this._handle) {
      return;
    }
    const rect = this._handle.getBoundingClientRect();
    const horizontal = this.orientation === "horizontal";
    const span = horizontal ? rect.width : rect.height;
    const coord = horizontal ? clientX : clientY;
    const origin = horizontal ? rect.left : rect.top;
    const offset =
      coord !== undefined
        ? Math.min(Math.max(16, coord - origin), Math.max(16, span - 16))
        : span / 2;

    if (horizontal) {
      anchor.style.cssText = `left:${offset}px;right:auto;width:1px;top:0;bottom:0`;
    } else {
      anchor.style.cssText = `top:${offset}px;bottom:auto;height:1px;left:0;right:0`;
    }
  }

  /** Recalculate the open menu's position after the host moves this handle. */
  public repositionMenu(): void {
    if (this._menuOpen) {
      this._menu?.reposition();
    }
  }

  private _scheduleMenuReposition() {
    if (this._repositionFrame !== undefined) {
      cancelAnimationFrame(this._repositionFrame);
    }
    this._repositionFrame = requestAnimationFrame(() => {
      this._repositionFrame = undefined;
      this._menu?.reposition();
    });
  }

  private _menuSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail.item.value;
    const keepOpen = this.menuItems.some(
      (entry) =>
        entry !== "divider" && entry.action === action && entry.keepOpen
    );
    if (keepOpen) {
      ev.preventDefault();
    }
    fireEvent(this, "resize-action", { action });
    if (keepOpen) {
      this._scheduleMenuReposition();
    }
  }

  private _menuHidden() {
    const menu = this._menu;
    if (!menu || menu.open) {
      return;
    }
    this._menuOpen = false;
    menu.anchorElement = undefined;
    if (this.disabled) {
      return;
    }
    const active = deepActiveElement();
    if (
      active &&
      active !== document.body &&
      active !== this &&
      active !== this._handle &&
      !this._inFlatTree(active, menu)
    ) {
      return;
    }
    this._handle?.focus({ preventScroll: true });
  }

  // Whether the node is drawn inside the container, following slots and
  // shadow roots, so items slotted into the menu, even through another
  // component's slot, count as in it
  private _inFlatTree(node: Node, container: Node): boolean {
    let current: Node | null = node;
    while (current) {
      if (current === container) {
        return true;
      }
      current =
        (current instanceof Element ? current.assignedSlot : null) ??
        (current.parentNode instanceof ShadowRoot
          ? current.parentNode.host
          : current.parentNode);
    }
    return false;
  }

  static styles: CSSResultGroup = css`
    :host {
      display: block;
      position: relative;
      box-sizing: border-box;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      --_bar-color: var(--ha-resize-handle-line-color, var(--divider-color));
      --_grip-opacity: 0.5;
    }

    :host([appearance="subtle"]) {
      width: var(--ha-resize-handle-size, 24px);
      height: 100%;
    }

    :host([appearance="subtle"][orientation="horizontal"]) {
      width: 100%;
      height: var(--ha-resize-handle-size, 24px);
    }

    :host([appearance="divider"]) {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
    }

    :host([disabled]) {
      pointer-events: none;
    }

    .handle {
      position: relative;
      width: 100%;
      height: 100%;
      cursor: col-resize;
      touch-action: none;
    }

    :host([orientation="horizontal"]) .handle {
      cursor: row-resize;
    }

    :host([disabled]) .handle {
      cursor: default;
    }

    .handle:focus {
      outline: none;
    }

    :host(:not([disabled])) .handle:focus-visible,
    :host(:not([disabled])) .handle.resizing,
    :host(:not([disabled])) .handle.menu-open {
      --_bar-color: var(--ha-resize-handle-active-color, var(--primary-color));
      --_grip-opacity: 1;
      --_subtle-opacity: 1;
      --_subtle-transform: scale(1);
    }

    @media (hover: hover) {
      :host(:not([disabled])) .handle:hover {
        --_bar-color: var(
          --ha-resize-handle-active-color,
          var(--primary-color)
        );
        --_grip-opacity: 1;
        --_subtle-opacity: 1;
        --_subtle-transform: scale(1);
      }
    }

    @media (hover: none), (pointer: coarse) {
      :host {
        --_grip-opacity: 0.85;
        --_subtle-opacity: 1;
        --_subtle-transform: scale(1);
      }
      .resize-shortcut {
        display: none;
      }
    }

    .resize-anchor {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      pointer-events: none;
    }

    :host([appearance="subtle"]) .handle::after {
      content: "";
      position: absolute;
      top: var(--ha-resize-handle-line-inset, var(--ha-space-4));
      bottom: var(--ha-resize-handle-line-inset, var(--ha-space-4));
      right: var(--ha-resize-handle-line-offset, 0);
      inset-inline-end: var(--ha-resize-handle-line-offset, 0);
      inset-inline-start: initial;
      width: 2px;
      border-radius: var(--ha-border-radius-pill, 9999px);
      background-color: var(--_bar-color);
      opacity: var(--_subtle-opacity, var(--ha-resize-handle-opacity, 0));
      transform: var(
        --_subtle-transform,
        var(--ha-resize-handle-transform, scaleY(0.3))
      );
      transition:
        opacity var(--ha-animation-duration-fast) ease-out,
        transform var(--ha-animation-duration-fast) ease-out,
        background-color var(--ha-animation-duration-fast) ease-out;
    }

    :host([appearance="subtle"][orientation="horizontal"]) .handle::after {
      top: auto;
      bottom: var(--ha-resize-handle-line-offset, 0);
      left: var(--ha-resize-handle-line-inset, var(--ha-space-4));
      right: var(--ha-resize-handle-line-inset, var(--ha-space-4));
      inset-inline-start: var(--ha-resize-handle-line-inset, var(--ha-space-4));
      inset-inline-end: var(--ha-resize-handle-line-inset, var(--ha-space-4));
      width: auto;
      height: 2px;
      transform: var(
        --_subtle-transform,
        var(--ha-resize-handle-transform, scaleX(0.3))
      );
    }

    :host([appearance="divider"]) .handle {
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: var(--_bar-color);
      transition: background-color var(--ha-animation-duration-fast) ease-out;
    }

    :host([appearance="divider"]) .handle::before {
      content: "";
      flex: none;
      width: 2px;
      height: var(--ha-space-8);
      display: var(--ha-resize-handle-grip-display, block);
      border-radius: var(--ha-border-radius-pill, 9999px);
      background-color: var(--secondary-text-color);
      opacity: var(--_grip-opacity);
      transition: opacity var(--ha-animation-duration-fast) ease-out;
    }

    :host([appearance="divider"][orientation="horizontal"]) .handle::before {
      width: var(--ha-space-8);
      height: 2px;
    }

    :host([appearance="divider"]) .handle::after {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      left: 50%;
      width: var(--ha-resize-handle-size, 24px);
      transform: translateX(-50%);
    }

    :host([appearance="divider"][orientation="horizontal"]) .handle::after {
      left: 0;
      right: 0;
      top: 50%;
      bottom: auto;
      width: auto;
      height: var(--ha-resize-handle-size, 24px);
      transform: translateY(-50%);
    }

    .resize-shortcut {
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s);
      margin-inline-start: var(--ha-space-4);
    }

    @media (forced-colors: active) {
      .handle:focus-visible {
        outline: 1px solid transparent;
      }
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-resize-handle": HaResizeHandle;
  }

  interface HASSDomEvents {
    "resize-start": undefined;
    "resize-move": { delta: number; inlineDelta: number };
    "resize-end": { cancelled: boolean };
    "resize-step": {
      direction: -1 | 1;
      inlineDirection: -1 | 1;
      large: boolean;
    };
    "resize-jump": { edge: "start" | "end" };
    "resize-action": { action: string };
    "resize-cancel": undefined;
  }

  interface HTMLElementEventMap {
    "resize-start": HASSDomEvent<HASSDomEvents["resize-start"]>;
    "resize-move": HASSDomEvent<HASSDomEvents["resize-move"]>;
    "resize-end": HASSDomEvent<HASSDomEvents["resize-end"]>;
    "resize-step": HASSDomEvent<HASSDomEvents["resize-step"]>;
    "resize-jump": HASSDomEvent<HASSDomEvents["resize-jump"]>;
    "resize-action": HASSDomEvent<HASSDomEvents["resize-action"]>;
    "resize-cancel": HASSDomEvent<HASSDomEvents["resize-cancel"]>;
  }
}
