import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import { keyed } from "lit/directives/keyed";
import { isInteractiveElement } from "../../common/dom/is-interactive-element";
import "../ha-ripple";
import { HaListItemBase } from "./ha-list-item-base";

/**
 * @element ha-list-item-button
 * @extends {HaListItemBase}
 *
 * @summary
 * Interactive list row. Renders an inner `<a>` when `href` is set, otherwise
 * a `<button>`. The full row is the hit target. The inner element takes
 * keyboard focus, so screen readers announce it as a button or link with its
 * state. In a list using roving tabindex, the list's tab stop is set on the
 * inner element of the active row, and that host has no `tabindex`. The other
 * rows have `tabindex="-1"` on the host, which takes them out of the Tab order
 * with everything in them. The host delegates focus, so focusing it, also with
 * the native `focus()`, focuses the inner element. `aria-label`,
 * `aria-current`, `aria-expanded` and `aria-keyshortcuts` set on the host are
 * also set on the inner element, so they are announced when it has focus. The
 * elements that `aria-describedby` on the host points to, like a tooltip, are
 * set on the inner element as `ariaDescribedByElements`, because an ID can't
 * point out of the shadow root. For a non-interactive row, use
 * `ha-list-item-base`.
 *
 * Only the headline and supporting text are rendered inside the `<a>` or
 * `<button>`, and its hit area is stretched over the whole row. The `start`
 * and `end` slots sit next to it, so controls placed there stay separate
 * controls for assistive technology. Slotted elements are raised above the
 * stretched hit area, except for icons, badges, plain text and empty dividers
 * without `tabindex`, so clicks and hover on those reach the row. To keep such
 * an element clickable on its own, like a drag handle, give it `z-index: 1`.
 * The `start` slot follows the `<a>` or `<button>` in the DOM and is shown
 * before it, so Tab and focus reach the row before a control in that slot.
 *
 * Subclasses customize the row with `_renderStart()`, `_renderContent()` and
 * `_renderEnd()`. `_renderInner()` is not used.
 *
 * @csspart base - The row container.
 * @csspart control - The inner `<a>` or `<button>`.
 * @csspart ripple - The ripple effect element.
 *
 * @attr {string} href - URL. When set, renders an `<a>` instead of a `<button>`.
 * @attr {string} target - Anchor `target` attribute (requires `href`).
 * @attr {string} rel - Anchor `rel` attribute (requires `href`).
 * @attr {string} download - Anchor `download` attribute (requires `href`).
 */
@customElement("ha-list-item-button")
export class HaListItemButton extends HaListItemBase {
  // Focus on the host, also from the native focus(), goes to the inner control
  static override shadowRootOptions: ShadowRootInit = {
    ...HaListItemBase.shadowRootOptions,
    delegatesFocus: true,
  };

  public override interactive = true;

  @property({ type: String }) public href?: string;

  @property({ type: String }) public target?: string;

  @property({ type: String }) public rel?: string;

  @property({ type: String }) public download?: string;

  // ARIA set on the row also goes on the inner control, which takes focus
  @property({ type: String, attribute: "aria-label", reflect: false })
  public override ariaLabel: string | null = null;

  @property({ type: String, attribute: "aria-current", reflect: false })
  public override ariaCurrent: string | null = null;

  @property({ type: String, attribute: "aria-expanded", reflect: false })
  public override ariaExpanded: string | null = null;

  @property({ type: String, attribute: "aria-keyshortcuts", reflect: false })
  public override ariaKeyShortcuts: string | null = null;

  @property({ type: String, attribute: "aria-describedby", reflect: false })
  public ariaDescribedBy: string | null = null;

  @query("#item") private _item?: HTMLElement;

  // The list's roving tabindex, set on the inner control
  @state() private _rovingTabIndex?: 0 | -1;

  public override activate(): void {
    this._item?.click();
  }

  public override setRovingTabIndex(tabIndex: 0 | -1 | undefined): void {
    // A negative tabindex on the host takes the row out of the Tab order with
    // everything in it, including slotted controls. So only the other rows get
    // one, and the active row keeps its inner control in the Tab order.
    if (tabIndex === -1) {
      this.tabIndex = -1;
    } else {
      this.removeAttribute("tabindex");
    }
    this._rovingTabIndex = tabIndex;
  }

  public override focus(options?: FocusOptions): void {
    if (this._item) {
      this._item.focus(options);
      return;
    }
    this.updateComplete.then(() => this._item?.focus(options));
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (!this._item) {
      return;
    }
    // An ID on the inner control can't point out of this shadow root, so the
    // described elements, like a tooltip next to the row, are set as references
    const root = this.getRootNode() as Document | ShadowRoot;
    const described = (this.ariaDescribedBy ?? "")
      .split(/\s+/)
      .map((id) => (id ? root.getElementById(id) : null))
      .filter((element): element is HTMLElement => element !== null);
    this._item.ariaDescribedByElements = described.length ? described : null;
  }

  protected override render(): TemplateResult {
    return this._renderBase(this._renderContent());
  }

  protected _renderBase(content: TemplateResult): TemplateResult {
    // The control comes before the start slot, so Tab and focus reach it before
    // controls placed there. CSS shows the start slot first. The ripple binds to
    // #item on connect, so render it after the control and recreate it with the
    // control
    return html`<div part="base" class="base" @click=${this._handleBaseClick}>
      ${this._renderControl(content)}${this._renderStart()}${keyed(
        `${this.href !== undefined}-${this.interactive}`,
        this._renderRipple()
      )}${this._renderEnd()}
    </div>`;
  }

  /** Renders the native `<a>` or `<button>` around the row content. */
  protected _renderControl(content: TemplateResult): TemplateResult {
    if (this.href !== undefined) {
      return html`<a
        part="control"
        class="control"
        id="item"
        href=${ifDefined(this.disabled ? undefined : this.href)}
        target=${ifDefined(this.target)}
        rel=${ifDefined(this.rel)}
        download=${ifDefined(this.download)}
        tabindex=${this._rovingTabIndex ?? -1}
        ha-list-item-control
        aria-disabled=${this.disabled ? "true" : "false"}
        aria-label=${ifDefined(this.ariaLabel ?? undefined)}
        aria-current=${ifDefined(this.ariaCurrent ?? undefined)}
        aria-expanded=${ifDefined(this.ariaExpanded ?? undefined)}
        aria-keyshortcuts=${ifDefined(this.ariaKeyShortcuts ?? undefined)}
      >
        ${content}
      </a>`;
    }
    return html`<button
      part="control"
      class="control"
      id="item"
      type="button"
      ?disabled=${this.disabled}
      tabindex=${this._rovingTabIndex ?? -1}
      ha-list-item-control
      aria-label=${ifDefined(this.ariaLabel ?? undefined)}
      aria-current=${ifDefined(this.ariaCurrent ?? undefined)}
      aria-expanded=${ifDefined(this.ariaExpanded ?? undefined)}
      aria-keyshortcuts=${ifDefined(this.ariaKeyShortcuts ?? undefined)}
    >
      ${content}
    </button>`;
  }

  private _renderRipple() {
    return html`<ha-ripple
      part="ripple"
      for="item"
      ?disabled=${this.disabled}
    ></ha-ripple>`;
  }

  // Raised slot content that is not a control, like a wrapper without
  // controls, still activates the row
  private _handleBaseClick(ev: MouseEvent): void {
    const item = this._item;
    if (!item || this.disabled) {
      return;
    }
    const path = ev.composedPath();
    const baseIndex = path.indexOf(ev.currentTarget as EventTarget);
    for (const node of path.slice(0, baseIndex)) {
      if (node === item || isInteractiveElement(node)) {
        return;
      }
    }
    ev.stopPropagation();
    // A copy of the event keeps modifier keys, so links can open in a new tab
    item.dispatchEvent(new MouseEvent("click", ev));
  }

  static styles: CSSResultGroup = [
    HaListItemBase.styles,
    css`
      :host {
        cursor: pointer;
        --ha-ripple-color: var(--primary-text-color);
        /* Smooth the hover when moving between controls in the row */
        --ha-ripple-hover-duration: var(--ha-animation-duration-fast);
      }
      :host([disabled]) {
        cursor: default;
      }
      .base {
        isolation: isolate;
      }
      /* The start slot follows the control in the DOM, but is shown before it */
      .base > .start {
        order: -1;
      }
      .control {
        display: flex;
        align-items: center;
        align-self: stretch;
        flex: 1 1 auto;
        min-width: 0;
        margin: 0;
        padding: 0;
        border: none;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: inherit;
        text-decoration: none;
        appearance: none;
        cursor: inherit;
      }
      /* Stretch the hit area of the control over the whole row */
      .control::before {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: var(--ha-list-item-focus-radius);
      }
      .control:focus-visible {
        outline: none;
      }
      /* The inner control has focus, so show the row's focus style */
      .base:has(> .control:focus-visible) {
        outline-color: var(--ha-color-focus);
        background-color: var(--ha-list-item-focus-background);
        animation: ha-list-item-focus-in var(--ha-animation-duration-normal)
          ease-in;
      }
      /*
       * Slotted content is painted above the hit area, so it can be clicked.
       * Icons, badges, text and empty dividers go below it, so clicks on
       * them reach the row.
       * Some icons are positioned, so they need a negative z-index.
       */
      ::slotted([slot="start"]),
      ::slotted([slot="end"]) {
        position: relative;
        z-index: 1;
      }
      ::slotted(
        :is(
          ha-svg-icon,
          ha-icon,
          ha-icon-next,
          ha-state-icon,
          ha-domain-icon,
          ha-floor-icon,
          ha-spinner,
          ha-progress-ring,
          ha-user-badge,
          ha-person-badge,
          ha-tree-indicator,
          ha-app-icon,
          state-badge,
          img,
          span,
          div:empty
        ):not([tabindex])
      ) {
        z-index: -1;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-list-item-button": HaListItemButton;
  }
}
