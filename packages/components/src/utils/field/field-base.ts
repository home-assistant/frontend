import {
  type CSSResultGroup,
  html,
  LitElement,
  nothing,
  type TemplateResult,
} from "lit";
import { property } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { ifDefined } from "lit/directives/if-defined.js";
// lit-analyzer's no-missing-import needs a value import. It doesn't register
// the element: the global.ts and scoped.ts of each field do.
import "../../components/info-button/hac-info-button";
import { fieldStyles } from "./field-styles";

/** Built-in texts of every field. */
export interface FieldTranslations {
  /** Marker after the label of a field that isn't required. */
  optional: string;
  /** Name of the (i) button, followed by the label. */
  moreInfo: string;
}

const INTERACTIVE = "a[href], button, input, select, textarea, [tabindex]";

/** Whether the event came from something in the element that takes focus. */
const fromInteractive = (ev: Event): boolean => {
  const path = ev.composedPath();
  return path
    .slice(0, path.indexOf(ev.currentTarget as EventTarget))
    .some((node) => node instanceof Element && node.matches(INTERACTIVE));
};

/**
 * Base of the form fields: the label row with "Optional" and the (i), the box
 * with the control, and the hint or error below it. Everything lives in one
 * render root, so `for` and `aria-describedby` reach the control.
 *
 * Subclasses render the control into the box with `renderControl()`, and add
 * to it with `renderStart()` and `renderEnd()`.
 */
export class FieldBase<
  T extends FieldTranslations = FieldTranslations,
> extends LitElement {
  /** Label above the box, also the accessible name of the control. */
  @property() public label?: string;

  /** Hides the label row, but keeps the label as the accessible name. */
  @property({ type: Boolean, reflect: true, attribute: "hide-label" })
  public hideLabel = false;

  /** Accessible name when it should differ from the label. Wins over `label`. */
  @property({ attribute: "accessible-label" })
  public accessibleLabel?: string;

  /**
   * Help text behind the (i) next to the label. Use the `description` slot
   * for content with links.
   */
  @property() public description?: string;

  /** Text below the box. An error replaces it. */
  @property() public hint?: string;

  /**
   * Error below the box, like one from the server. Shows right away and makes
   * the field invalid until it is cleared.
   */
  @property() public error?: string;

  @property({ type: Boolean, reflect: true }) public required = false;

  @property({ type: Boolean, reflect: true }) public disabled = false;

  @property({ type: Boolean, reflect: true }) public readonly = false;

  /** Hides the "Optional" marker of a field that isn't required. */
  @property({ type: Boolean, attribute: "hide-optional" })
  public hideOptional = false;

  /** Replaces built-in texts, like `{ optional: "Optional" }` translated. */
  @property({ attribute: false }) public translations?: Partial<T>;

  /**
   * Whether the field has slots. A field that renders into its light DOM has
   * none, and takes its texts from the properties only.
   */
  protected static slotted = true;

  /**
   * Whether the box holds several controls, like hours and minutes. The label
   * and the hint or error then belong to the box, a `group`, and each control
   * needs a name of its own.
   */
  protected static group = false;

  private _childObserver?: MutationObserver;

  public connectedCallback(): void {
    super.connectedCallback();
    if (!this._slotted) {
      return;
    }
    // Slots that are only rendered when they have content, like the hint.
    // A child's slot attribute is only seen with subtree, so skip changes
    // further down.
    this._childObserver ??= new MutationObserver((records) => {
      const own = records.some(
        (record) =>
          (record.type === "childList"
            ? record.target
            : record.target.parentNode) === this
      );
      if (own) {
        this.requestUpdate();
      }
    });
    this._childObserver.observe(this, {
      childList: true,
      subtree: true,
      attributeFilter: ["slot"],
    });
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._childObserver?.disconnect();
  }

  /** English defaults of the built-in texts. Subclasses can translate them. */
  protected defaultTranslations(): T {
    return { optional: "Optional", moreInfo: "More info" } as T;
  }

  /** The built-in texts: the defaults, with `translations` on top. */
  protected get texts(): T {
    const texts = this.defaultTranslations();
    for (const [key, value] of Object.entries(this.translations ?? {})) {
      // An empty text, like a translation that isn't loaded yet, keeps the default
      if (value) {
        texts[key as keyof T] = value as T[keyof T];
      }
    }
    return texts;
  }

  /**
   * The id of a part of the field, like `hint`. In a shadow root the name is
   * enough, since ids only need to be unique there. A field in the light DOM
   * overrides this to make them unique on the page.
   */
  protected idFor(name: string): string {
    return name;
  }

  /** The id of the control, for the label's `for`. */
  protected controlId(): string {
    return "control";
  }

  /** Whether the field is disabled, also by a disabled `fieldset` around it. */
  protected isDisabled(): boolean {
    return this.disabled;
  }

  /** The error to show, if any. */
  protected errorText(): string | undefined {
    return this.error || undefined;
  }

  /** Focuses the control, for a press on empty space in the box. */
  protected focusControl(): void {
    // Subclasses focus their control
  }

  protected hasSlotted(name: string): boolean {
    return (
      this._slotted &&
      Array.from(this.children).some((child) => child.slot === name)
    );
  }

  /** A slot with `fallback` as its default content, or only the fallback. */
  protected renderSlot(name: string, fallback: unknown = nothing): unknown {
    return this._slotted
      ? html`<slot name=${name}>${fallback}</slot>`
      : fallback;
  }

  private get _slotted(): boolean {
    return (this.constructor as typeof FieldBase).slotted;
  }

  private get _group(): boolean {
    return (this.constructor as typeof FieldBase).group;
  }

  private get _hasLabel(): boolean {
    return Boolean(this.label) || this.hasSlotted("label");
  }

  protected get hasDescription(): boolean {
    return Boolean(this.description) || this.hasSlotted("description");
  }

  /** Ids for the control's `aria-describedby`, in reading order. */
  protected describedByIds(): string[] {
    const ids: string[] = [];
    if (this.errorText()) {
      ids.push(this.idFor("error"));
    } else if (this.hint || this.hasSlotted("hint")) {
      ids.push(this.idFor("hint"));
    }
    ids.push(...this.extraDescribedByIds());
    if (this.hasDescription) {
      ids.push(this.idFor("description"));
    }
    return ids;
  }

  /** More ids for `aria-describedby`, read after the hint or error. */
  protected extraDescribedByIds(): string[] {
    return [];
  }

  /** Whether the box has buttons at its end, which sit closer to the edge. */
  protected hasEndButtons(): boolean {
    return this.hasSlotted("end");
  }

  protected render(): TemplateResult {
    const group = this._group;
    return html`
      <div
        part="form-control"
        class=${classMap({
          field: true,
          invalid: Boolean(this.errorText()),
          disabled: this.isDisabled(),
          readonly: this.readonly,
        })}
      >
        ${this.renderLabelRow()}
        <div
          part="input-wrapper"
          class=${classMap({ box: true, "with-end": this.hasEndButtons() })}
          role=${ifDefined(group ? "group" : undefined)}
          aria-label=${ifDefined((group && this.accessibleLabel) || undefined)}
          aria-labelledby=${ifDefined(
            group && this._hasLabel && !this.accessibleLabel
              ? this.idFor("label")
              : undefined
          )}
          aria-describedby=${ifDefined(
            (group && this.describedByIds().join(" ")) || undefined
          )}
          @pointerdown=${this._handleBoxPointerDown}
        >
          ${this.renderStart()}${this.renderControl()}${this.renderEnd()}
        </div>
        ${this.renderSupport()}
      </div>
    `;
  }

  protected renderLabelRow(): TemplateResult {
    const hasLabel = this._hasLabel;
    const visible = hasLabel && !this.hideLabel;
    return html`
      <div
        part="label-row"
        class=${classMap({ "label-row": true, "screen-reader-only": !visible })}
        ?hidden=${!hasLabel}
      >
        <label
          id=${this.idFor("label")}
          part="form-control-label"
          class="label"
          for=${ifDefined(this._group ? undefined : this.controlId())}
          @click=${this._group ? this._handleGroupLabelClick : undefined}
          >${this.renderSlot("label", this.label)}</label
        >
        ${
          visible && !this.required && !this.readonly && !this.hideOptional
            ? html`<span part="optional" class="optional"
                >${this.texts.optional}</span
              >`
            : nothing
        }
        ${
          visible && this.hasDescription
            ? html`<hac-info-button
                part="description-button"
                accessible-label=${
                  this.label
                    ? `${this.texts.moreInfo}, ${this.label}`
                    : this.texts.moreInfo
                }
                >${this._renderDescription()}</hac-info-button
              >`
            : nothing
        }
      </div>
      ${
        !visible && this.hasDescription
          ? html`<div hidden>${this._renderDescription()}</div>`
          : nothing
      }
    `;
  }

  protected renderStart(): unknown {
    return this.renderSlot("start");
  }

  protected renderControl(): unknown {
    return nothing;
  }

  protected renderEnd(): unknown {
    return this.renderSlot("end");
  }

  /** The error, or else the hint. */
  protected renderSupport(): TemplateResult {
    const error = this.errorText();
    // The error row stays rendered, so screen readers read new errors right
    // away, even while the focus is somewhere else
    return html`<div
        part="error"
        id=${this.idFor("error")}
        class=${classMap({
          support: true,
          error: true,
          "screen-reader-only": !error,
        })}
        aria-live="polite"
      >
        ${error}
      </div>
      ${
        !error && (this.hint || this.hasSlotted("hint"))
          ? html`<div part="hint" id=${this.idFor("hint")} class="support">
              ${this.renderSlot("hint", this.hint)}
            </div>`
          : nothing
      }`;
  }

  private _renderDescription(): TemplateResult {
    return html`<div id=${this.idFor("description")}>
      ${this.renderSlot("description", this.description)}
    </div>`;
  }

  private _handleBoxPointerDown(ev: PointerEvent): void {
    if (this.isDisabled()) {
      return;
    }
    if (!fromInteractive(ev)) {
      // Keeps the focus from moving to the body first
      ev.preventDefault();
      this.focusControl();
    }
  }

  // A label can only point to a single control, not to a group
  private _handleGroupLabelClick(ev: Event): void {
    if (!this.isDisabled() && !fromInteractive(ev)) {
      this.focusControl();
    }
  }

  static styles: CSSResultGroup = fieldStyles;
}
