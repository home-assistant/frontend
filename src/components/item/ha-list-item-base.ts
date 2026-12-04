import type { CSSResultGroup, PropertyValues } from "lit";
import { css } from "lit";
import { customElement, property } from "lit/decorators";
import { fireEvent } from "../../common/dom/fire_event";
import type { HaListBase } from "../list/ha-list-base";
import "../list/types";
import type { HaListItemRegistrationDetail } from "../list/types";
import { HaRowItem } from "./ha-row-item";

/**
 * @element ha-list-item-base
 * @extends {HaRowItem}
 *
 * @summary
 * Non-interactive list row (role `listitem`). Base class for
 * `ha-list-item-button`, `ha-list-item-option`.
 *
 * @cssprop --ha-list-item-focus-radius - Focus outline border-radius.
 * @cssprop --ha-list-item-focus-width - Focus outline width (steady state).
 * @cssprop --ha-list-item-focus-width-start - Focus outline width at the start of the focus-in animation.
 * @cssprop --ha-list-item-focus-offset - Focus outline offset.
 * @cssprop --ha-list-item-focus-background - Background color applied on keyboard focus.
 * @cssprop --ha-list-item-active-background - Background color of the active row in a list with `virtual-focus`. Defaults to `--ha-list-item-focus-background`.
 *
 * @attr {boolean} interactive - Opts the row into the parent list's roving tabindex. Interactive subclasses set this automatically.
 * @attr {boolean} active - Set by a parent list with `virtual-focus` on the row that keyboard navigation points at.
 */
@customElement("ha-list-item-base")
export class HaListItemBase extends HaRowItem {
  /**
   * Whether the item takes keyboard focus. Read by the parent list to decide
   * if it should be part of the roving-tabindex ring. Interactive subclasses
   * (`ha-list-item-button`, `-option`, `-todo`) override the default to `true`.
   * For the plain base row, set the `interactive` attribute to opt into focus
   * (useful for sortable rows where you need keyboard reorder but no click
   * action).
   */
  @property({ type: Boolean, reflect: true }) public interactive = false;

  /**
   * Whether keyboard navigation points at this row while DOM focus stays
   * outside the list. Set by a parent list with `virtual-focus`.
   */
  @property({ type: Boolean, reflect: true }) public active = false;

  /** Host `role` attribute. Subclasses override. */
  protected readonly defaultRole: string = "listitem";

  // The list this row registered with.
  protected _list?: HaListBase;

  public connectedCallback(): void {
    super.connectedCallback();
    if (!this.hasAttribute("ha-list-item")) {
      this.setAttribute("ha-list-item", "");
    }
    if (!this.hasAttribute("role")) {
      this.setAttribute("role", this.defaultRole);
    }
    const detail: HaListItemRegistrationDetail = { item: this };
    fireEvent(this, "ha-list-item-register", detail);
    this._list = detail.list;
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._list) {
      fireEvent(this._list, "ha-list-item-unregister", { item: this });
      this._list = undefined;
    }
  }

  protected updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    // The list only reads focusability on (un)registration, so tell it when
    // the row starts or stops taking focus later on
    if (
      this._list &&
      ((changed.has("disabled") && changed.get("disabled") !== undefined) ||
        (changed.has("interactive") &&
          changed.get("interactive") !== undefined))
    ) {
      this._list.requestListItemsUpdate();
    }
  }

  /**
   * Activate the item (Enter/Space from the parent list). Default dispatches
   * a click on the host. Subclasses that wrap a native element (e.g. `<a>`)
   * override this to click the inner element so browser default actions
   * (like anchor navigation) fire.
   */
  public activate(): void {
    this.click();
  }

  /**
   * Called by the parent list to place the row in its roving tabindex: `0`
   * for the Tab stop, `-1` for the other rows, `undefined` to take the row
   * out. Subclasses whose inner control takes focus override this to set it
   * there.
   */
  public setRovingTabIndex(tabIndex: 0 | -1 | undefined): void {
    if (tabIndex === undefined) {
      this.removeAttribute("tabindex");
      return;
    }
    this.tabIndex = tabIndex;
  }

  static styles: CSSResultGroup = [
    HaRowItem.styles,
    css`
      :host {
        --ha-list-item-focus-radius: var(--ha-border-radius-sm);
        --ha-list-item-focus-width: 2px;
        --ha-list-item-focus-width-start: var(--ha-space-2);
        --ha-list-item-focus-offset: -2px;
        --ha-list-item-focus-background: var(
          --ha-color-fill-neutral-quiet-hover
        );
      }
      :host(:focus) {
        outline: none;
      }
      .base {
        border-radius: var(--ha-list-item-focus-radius);
        outline: var(--ha-list-item-focus-width) solid transparent;
        outline-offset: var(--ha-list-item-focus-offset);
        transition:
          outline-color var(--ha-animation-duration-fast) ease-out,
          background-color var(--ha-animation-duration-fast) ease-out;
      }
      @keyframes ha-list-item-focus-in {
        from {
          outline-width: var(--ha-list-item-focus-width-start);
          outline-offset: calc(-1 * var(--ha-list-item-focus-width-start));
        }
        to {
          outline-width: var(--ha-list-item-focus-width);
          outline-offset: var(--ha-list-item-focus-offset);
        }
      }
      :host(:focus-visible) .base {
        outline-color: var(--ha-color-focus);
        background-color: var(--ha-list-item-focus-background);
        animation: ha-list-item-focus-in var(--ha-animation-duration-normal)
          ease-in;
      }
      :host([active]:not([disabled])) .base {
        background-color: var(
          --ha-list-item-active-background,
          var(--ha-list-item-focus-background)
        );
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-list-item-base": HaListItemBase;
  }
}
