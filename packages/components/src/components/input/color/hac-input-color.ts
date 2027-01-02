import {
  css,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { property, query, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { live } from "lit/directives/live.js";
import { styleMap } from "lit/directives/style-map.js";
import { closePath } from "../../../icons/close";
import { renderIcon } from "../../../icons/render-icon";
import { isPlainEnter, submitOnEnter } from "../../../utils/element/form";
import {
  type FieldValidityKey,
  FormFieldBase,
} from "../../../utils/field/form-field-base";
import type { HacInputColorTranslations } from "./types";

/** Tag name of the element. */
export const TAG_NAME = "hac-input-color";

// Short and long form, each with an optional alpha that the field drops
const HEX = /^#?(?:([0-9a-f]{3})[0-9a-f]?|([0-9a-f]{6})(?:[0-9a-f]{2})?)$/i;

const NOT_HEX = /[^0-9a-f]/i;

// Typed text that is a color right away, without waiting for the commit
const FULL_HEX = /^[0-9a-f]{6}$/i;

const MAX_DIGITS = 6;

// The native picker can't be empty. Picking black from an empty field only
// counts if it starts on another color.
const EMPTY_PICKER = "#010101";

/**
 * `#rrggbb` in lowercase for `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` and all
 * of them without `#`, else `undefined`. Alpha is dropped.
 */
export const parseHexColor = (text: string): string | undefined => {
  const match = HEX.exec(text.trim());
  if (!match) {
    return undefined;
  }
  const [, short, long] = match;
  return short
    ? `#${short.toLowerCase().replace(/./g, (digit) => digit + digit)}`
    : `#${long.toLowerCase()}`;
};

/**
 * A color field: a swatch that opens the browser's color picker, and the hex
 * value to type or paste. Unlike the native `input type="color"`, it can be
 * empty, for "no color".
 *
 * - `value` is always `#rrggbb` in lowercase, or `""`. The `#` is a fixed
 *   prefix in the box, so only hex digits can be typed. Six typed digits
 *   change the value right away. Shorter forms like `#rgb`, and capitals,
 *   become the value once committed, like when leaving the field or pressing
 *   Enter. Typed text that isn't a color keeps the last value and makes the
 *   field invalid.
 * - Pasted and dropped colors, also with `#`, replace the value. Their
 *   alpha, like in `#rrggbbaa`, is dropped.
 * - `with-clear` adds a button that empties the field. Other buttons, like
 *   one that copies the value, go in the `end` slot.
 * - `hex-readonly` keeps the hex from being typed, while the swatch still
 *   picks a color.
 * - `hide-hex` fills the box with the swatch, up to the buttons at its end.
 *   It takes the label then, and reads the value as its description.
 * - `appearance="swatch"` is only the round swatch, for rows that have their
 *   label elsewhere. The label, hint and error are read by screen readers but
 *   not shown; an error shows as a ring around the swatch.
 *
 * @element hac-input-color
 *
 * @summary
 * Color field with a swatch that opens a color picker and the hex value, or
 * only the swatch.
 *
 * @slot label - The label, when it needs more than text. Overrides `label`.
 * @slot description - Help text with links for the (i). Overrides `description`.
 * @slot hint - The hint, when it needs more than text. Overrides `hint`.
 * @slot start - Content after the swatch, before the hex value.
 * @slot end - Content after the hex value, like a button.
 *
 * @csspart form-control - The whole field.
 * @csspart label-row - The row with the label, "Optional" and the (i).
 * @csspart form-control-label - The `label` element.
 * @csspart optional - The "Optional" marker.
 * @csspart description-button - The `hac-info-button` that opens the description.
 * @csspart input-wrapper - The box around the swatch and the hex value.
 * @csspart swatch - The button that shows the color and opens the picker.
 * @csspart prefix - The `#` before the hex value.
 * @csspart input - The native `input` with the hex digits.
 * @csspart clear-button - The clear button.
 * @csspart hint - The hint.
 * @csspart error - The error.
 *
 * @cssprop {<length>} [--hac-field-min-height=44px] - Minimum height of the box. The buttons in it are 8px smaller.
 * @cssprop {<length>} [--hac-field-border-radius=16px] - Corner radius of the box.
 * @cssprop {<color>} --hac-field-background - Background of the box.
 * @cssprop {<color>} --hac-field-border-color - Border of the box.
 * @cssprop {<color>} --hac-field-focus-color - Border of the box while focused.
 * @cssprop {<color>} --hac-field-error-color - Border of the box and text of an error.
 *
 * @cssstate user-invalid - The field shows an error.
 * @cssstate blank - The field is empty.
 *
 * @fires input - The hex text or the value changed, while typing, pasting or picking.
 * @fires change - The value was committed, like when leaving the field or closing the picker.
 * @fires hac-input-color-clear - The clear button emptied the field.
 */
export class HacInputColor extends FormFieldBase<HacInputColorTranslations> {
  /** The field with the hex value, or only the round swatch. */
  // Spelled out, so the manifest and Storybook list the options
  @property({ reflect: true })
  public appearance: "field" | "swatch" = "field";

  /** Fills the box with the swatch, without the hex value. */
  @property({ type: Boolean, reflect: true, attribute: "hide-hex" })
  public hideHex = false;

  /** Keeps the hex from being typed. The swatch still picks a color. */
  @property({ type: Boolean, attribute: "hex-readonly" })
  public hexReadonly = false;

  /** Adds a button that empties the field, while it has a value. */
  @property({ type: Boolean, attribute: "with-clear" }) public withClear =
    false;

  /**
   * `text` while the hex can be typed, else `color`, like the native input
   * it stands for. Enter submits a form only with a single text field.
   */
  public get type(): "text" | "color" {
    return this._swatchIsControl ? "color" : "text";
  }

  @query(".control") private _input?: HTMLInputElement;

  @query(".swatch") private _swatch?: HTMLButtonElement;

  @query(".picker") private _picker?: HTMLInputElement;

  // The typed text while it differs from the value, like `03A` or `03a9f`
  @state() private _draft?: string;

  // The value of the last change event, so one is sent only for a new value
  private _changedValue?: string;

  public get value(): string {
    // The value attribute is only made a color on the next render
    return this.currentValue ?? (parseHexColor(this.defaultValue ?? "") || "");
  }

  /** Anything that isn't a color, like `red`, empties the field. */
  public set value(value: string | null | undefined) {
    const color = (value && parseHexColor(value)) || "";
    // A parent that sets the value back on every input keeps the typing, and
    // still gets the change event once it is committed
    if (color !== this.value) {
      this._draft = undefined;
      this._changedValue = color;
    }
    super.value = color;
  }

  /** Opens the color picker. */
  public showPicker(): void {
    this.renderPending();
    if (this.isDisabled() || this.readonly) {
      return;
    }
    this.openPicker();
  }

  public focus(options?: FocusOptions): void {
    this.renderPending();
    this.validityAnchor()?.focus(options);
  }

  public blur(): void {
    this.validityAnchor()?.blur();
  }

  public formResetCallback(): void {
    this._draft = undefined;
    this._changedValue = undefined;
    super.formResetCallback();
    // The form data would keep a short color until the next render
    this.syncValidity();
  }

  protected defaultTranslations(): HacInputColorTranslations {
    return {
      ...super.defaultTranslations(),
      clear: "Clear",
      pickColor: "Pick color",
      noColor: "No color",
      valueMissing: "Pick a color.",
      patternMismatch: "Enter a color like #03a9f4.",
    };
  }

  /**
   * Opens the browser's color picker. The swatch opens the picker only
   * through this, so a picker of our own can take its place.
   */
  protected openPicker(): void {
    const picker = this._picker;
    if (!picker) {
      return;
    }
    // A value set right before isn't rendered yet, and waiting for it would
    // lose the click that allows opening the picker
    picker.value = parseHexColor(this.value) ?? EMPTY_PICKER;
    // From Chrome 99, Safari 16 and Firefox 101
    if ("showPicker" in picker) {
      try {
        picker.showPicker();
        return;
      } catch (_err) {
        // Like in a cross-origin iframe, where the click below still works
      }
    }
    picker.click();
  }

  protected readConstraints(): Partial<Record<FieldValidityKey, boolean>> {
    const draft = this._draft;
    return {
      valueMissing: this.required && this.isBlank(),
      patternMismatch: Boolean(draft) && !parseHexColor(draft!),
    };
  }

  protected validityAnchor(): HTMLElement | undefined {
    return (this._swatchIsControl ? this._swatch : this._input) ?? undefined;
  }

  // A short color like `f0a` counts before it is committed
  protected formValue(): string {
    return (this._draft && parseHexColor(this._draft)) || this.value;
  }

  protected isBlank(): boolean {
    return !this.value && !this._draft;
  }

  protected extraDescribedByIds(): string[] {
    return this._swatchIsControl ? ["swatch-value"] : [];
  }

  protected hasEndButtons(): boolean {
    return this._showClear || super.hasEndButtons();
  }

  protected controlId(): string {
    return this._swatchIsControl ? "swatch" : "input";
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    if (changedProps.has("defaultValue")) {
      // Null once the value attribute is removed
      this.defaultValue = parseHexColor(this.defaultValue ?? "") ?? "";
    }
    if (this._swatchIsControl || this.hexReadonly) {
      // Text that can't be edited anymore keeps the color it had
      this._draft = undefined;
    }
    super.willUpdate(changedProps);
  }

  protected render(): TemplateResult {
    if (this.appearance !== "swatch") {
      return super.render();
    }
    return html`<div
      part="form-control"
      class=${classMap({
        field: true,
        "swatch-only": true,
        invalid: Boolean(this.errorText()),
        disabled: this.isDisabled(),
        readonly: this.readonly,
      })}
    >
      <label
        id="label"
        part="form-control-label"
        class="screen-reader-only"
        for="swatch"
        >${this.renderSlot("label", this.label)}</label
      >
      ${
        this.hasDescription
          ? html`<div hidden>
              <div id="description">
                ${this.renderSlot("description", this.description)}
              </div>
            </div>`
          : nothing
      }
      ${this._renderSwatch()}
      <div class="screen-reader-only">${this.renderSupport()}</div>
    </div>`;
  }

  protected renderStart() {
    return html`${this._renderSwatch()}${super.renderStart()}`;
  }

  protected renderControl() {
    if (this._swatchIsControl) {
      return nothing;
    }
    const describedBy = this.describedByIds().join(" ");
    // Together and left to right, also in right-to-left languages
    return html`<span class="hex"
      ><span part="prefix" class="affix" aria-hidden="true">#</span
      ><input
        part="input"
        id="input"
        class="control"
        type="text"
        ?disabled=${this.isDisabled()}
        ?readonly=${this.readonly || this.hexReadonly}
        ?required=${this.required}
        maxlength=${MAX_DIGITS}
        .value=${live(this._draft ?? this.value.replace(/^#/, ""))}
        autocomplete="off"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        aria-label=${ifDefined(this.accessibleLabel || undefined)}
        aria-describedby=${ifDefined(describedBy || undefined)}
        aria-invalid=${this.errorText() ? "true" : "false"}
        @beforeinput=${this._handleBeforeInput}
        @paste=${this._handlePaste}
        @drop=${this._handleDrop}
        @input=${this._handleInput}
        @change=${this._commit}
        @keydown=${this._handleKeyDown}
        @blur=${this.handleBlur}
    /></span>`;
  }

  protected renderEnd() {
    return html`${
      this._showClear
        ? html`<button
            part="clear-button"
            class="icon-button"
            type="button"
            aria-label=${this.texts.clear}
            @click=${this._handleClear}
          >
            ${renderIcon(closePath)}
          </button>`
        : nothing
    }${super.renderEnd()}`;
  }

  protected handleBlur(): void {
    this._commit();
    super.handleBlur();
  }

  private get _swatchIsControl(): boolean {
    return this.appearance === "swatch" || this.hideHex;
  }

  private get _showClear(): boolean {
    return (
      this.appearance !== "swatch" &&
      this.withClear &&
      Boolean(this.value || this._draft) &&
      !this.isDisabled() &&
      !this.readonly
    );
  }

  private _renderSwatch() {
    const color = this.value;
    const isControl = this._swatchIsControl;
    const filled = this.hideHex && this.appearance !== "swatch";
    const error = this.errorText();
    return html`<span class="swatch-wrapper">
      <button
        part="swatch"
        id="swatch"
        class=${classMap({ swatch: true, empty: !color })}
        type="button"
        ?disabled=${this.isDisabled()}
        aria-disabled=${ifDefined(
          this.readonly && !this.isDisabled() ? "true" : undefined
        )}
        aria-label=${ifDefined(this._swatchLabel(isControl))}
        aria-labelledby=${ifDefined(
          isControl || this._swatchLabel(isControl)
            ? undefined
            : `swatch-action ${this.idFor("label")}`
        )}
        aria-describedby=${ifDefined(
          (isControl && this.describedByIds().join(" ")) || undefined
        )}
        aria-invalid=${ifDefined(
          isControl ? (error ? "true" : "false") : undefined
        )}
        @click=${this.showPicker}
        @blur=${isControl ? this.handleBlur : nothing}
      >
        <span class="dot" style=${styleMap({ backgroundColor: color || null })}
          >${
            filled && !color
              ? html`<span aria-hidden="true">${this.texts.noColor}</span>`
              : nothing
          }</span
        >
      </button>
      ${
        isControl
          ? nothing
          : html`<span id="swatch-action" hidden>${this.texts.pickColor}</span>`
      }
      ${
        isControl
          ? html`<span id="swatch-value" hidden
              >${color || this.texts.noColor}</span
            >`
          : nothing
      }
      <input
        class="picker"
        type="color"
        tabindex="-1"
        aria-hidden="true"
        ?disabled=${this.isDisabled() || this.readonly}
        .value=${live(color || EMPTY_PICKER)}
        @input=${this._handlePickerInput}
        @change=${this._commit}
      />
    </span>`;
  }

  // Names the swatch next to the hex apart from other color fields, also
  // with a slotted label through aria-labelledby
  private _swatchLabel(isControl: boolean): string | undefined {
    if (isControl) {
      return this.accessibleLabel || undefined;
    }
    if (this.accessibleLabel) {
      return `${this.texts.pickColor}, ${this.accessibleLabel}`;
    }
    return this.label || this.hasSlotted("label")
      ? undefined
      : this.texts.pickColor;
  }

  /** Sets the value from inside, without a change event yet. */
  private _setValue(value: string): void {
    this._changedValue ??= this.value;
    this._draft = undefined;
    this.currentValue = value;
    this.dirty = true;
    this.requestUpdate("value");
    // Before the event reaches listeners outside, which may read the form
    this.syncValidity();
  }

  // Only hex digits can be typed; the # is the prefix
  private _handleBeforeInput(ev: InputEvent): void {
    if (
      ev.inputType === "insertText" &&
      !ev.isComposing &&
      ev.data &&
      NOT_HEX.test(ev.data)
    ) {
      ev.preventDefault();
    }
  }

  private _handleInput(ev: Event): void {
    const text = (ev.target as HTMLInputElement).value;
    this.dirty = true;
    const committed = (this._changedValue ??= this.value);
    if (!text) {
      this._setValue("");
      return;
    }
    this._draft = text;
    // Back to the last committed color once the text isn't a full one
    this.currentValue = FULL_HEX.test(text)
      ? `#${text.toLowerCase()}`
      : committed;
    this.requestUpdate("value");
    this.syncValidity();
  }

  /**
   * Takes over the typed text, if it is a color, and sends a change event
   * when the value differs from the last one.
   */
  private _commit(): void {
    const draft = this._draft;
    const color = draft ? parseHexColor(draft) : undefined;
    if (draft && !color) {
      // Not for a color that was only there while typing
      return;
    }
    if (color) {
      // A short color like `f0a` only becomes the value now
      const changed = color !== this.value;
      this._setValue(color);
      if (changed) {
        this.dispatchEvent(
          new Event("input", { bubbles: true, composed: true })
        );
      }
    }
    const value = this.value;
    // Undefined while nothing was edited since the last reset
    if (this._changedValue !== undefined && value !== this._changedValue) {
      this._changedValue = value;
      this.dispatchEvent(
        new Event("change", { bubbles: true, composed: true })
      );
    }
  }

  private _handleKeyDown(ev: KeyboardEvent): void {
    if (isPlainEnter(ev)) {
      this._commit();
      submitOnEnter(ev, () => this.form);
    }
  }

  private _handlePaste(ev: ClipboardEvent): void {
    this._handleInsert(ev, ev.clipboardData?.getData("text/plain"));
  }

  private _handleDrop(ev: DragEvent): void {
    this._handleInsert(ev, ev.dataTransfer?.getData("text/plain"));
  }

  // A pasted or dropped color replaces the value, # or not. Other hex digits
  // go in where the cursor is, and anything else is left out.
  private _handleInsert(ev: Event, text: string | undefined): void {
    const input = this._input;
    if (!input || input.readOnly || text === undefined) {
      return;
    }
    ev.preventDefault();
    const color = parseHexColor(text);
    if (color) {
      this._setValue(color);
      this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      return;
    }
    const digits = text.replace(/[^0-9a-f]/gi, "");
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const room = MAX_DIGITS - (input.value.length - (end - start));
    if (!digits || room <= 0) {
      return;
    }
    input.setRangeText(digits.slice(0, room), start, end, "end");
    // Goes through _handleInput and out of the field like typed text
    input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  }

  // Before the event leaves the field, so listeners read the new value
  private _handlePickerInput(ev: Event): void {
    this._setValue((ev.target as HTMLInputElement).value.toLowerCase());
  }

  private _handleClear(): void {
    this._setValue("");
    this.dispatchEvent(
      new CustomEvent("hac-input-color-clear", {
        bubbles: true,
        composed: true,
      })
    );
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    this._commit();
    // The button goes away with the value
    this.focus();
  }

  static styles = [
    FormFieldBase.styles,
    css`
      :host([appearance="swatch"]) {
        display: inline-block;
        vertical-align: middle;
      }

      .control {
        font-variant-numeric: tabular-nums;
      }

      .hex {
        flex: 1;
        display: flex;
        align-items: center;
        align-self: stretch;
        min-width: 0;
        direction: ltr;
      }

      /* Next to the swatch, which is on the right then */
      .hex:dir(rtl) {
        justify-content: flex-end;
      }

      .hex:dir(rtl) .control {
        flex: 0 1 auto;
        width: calc(6ch + 4px);
      }

      .affix {
        flex: none;
        color: var(--_secondary-color);
        font-size: var(--ha-font-size-l, 16px);
        line-height: 20px;
      }

      .swatch-wrapper {
        position: relative;
        flex: none;
        display: inline-flex;
      }

      /* As close to the edge as the buttons at the end */
      .box .swatch-wrapper {
        margin-inline-start: calc(
          var(--_button-inset) - 1px - var(--ha-space-4, 16px)
        );
      }

      .swatch {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: var(--_button-size);
        height: var(--_button-size);
        margin: 0;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
      }

      .swatch-only .swatch {
        width: 40px;
        height: 40px;
      }

      .field.disabled .swatch,
      .field.readonly .swatch {
        cursor: default;
      }

      @media (hover: hover) {
        .field:not(.disabled, .readonly) .swatch:hover {
          background-color: color-mix(in srgb, currentColor 10%, transparent);
        }
      }

      .swatch:focus-visible {
        outline: 2px solid var(--_focus-color);
        outline-offset: -2px;
      }

      .dot {
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        /* Keeps colors like the background's apart from it */
        box-shadow: inset 0 0 0 1px
          color-mix(in srgb, var(--_text-color) 20%, transparent);
      }

      /* High contrast modes would show every color the same */
      .swatch:not(.empty) .dot {
        forced-color-adjust: none;
      }

      .swatch-only .dot {
        width: 32px;
        height: 32px;
      }

      .swatch.empty .dot {
        background: linear-gradient(
          to bottom right,
          transparent calc(50% - 1px),
          var(--_secondary-color) calc(50% - 1px),
          var(--_secondary-color) calc(50% + 1px),
          transparent calc(50% + 1px)
        );
        box-shadow: inset 0 0 0 1px var(--_secondary-color);
      }

      /* Apart from the swatch, so it shows on red too. An outline follows the
         round corners from Chrome 94 and Safari 16.4, a square one before. */
      .swatch-only.invalid .dot {
        outline: 2px solid var(--_error-color);
        outline-offset: 2px;
      }

      /* Without the hex, the swatch fills the box up to the buttons */
      :host([hide-hex]) .box {
        padding-inline: calc(var(--_button-inset) - 1px);
        cursor: default;
      }

      :host([hide-hex]) .box .swatch-wrapper {
        flex: 1;
        margin-inline-start: 0;
      }

      :host([hide-hex]) .box .swatch {
        width: 100%;
        border-radius: var(--ha-border-radius-lg, 12px);
      }

      :host([hide-hex]) .box .dot {
        width: 100%;
        height: 100%;
        border-radius: inherit;
      }

      :host([hide-hex]) .box .swatch.empty .dot {
        background: none;
        box-shadow: none;
        border: 1px dashed var(--_secondary-color);
        color: var(--_secondary-color);
        font-size: var(--ha-font-size-m, 14px);
      }

      :host([hide-hex]) .box .swatch:focus-visible {
        outline-offset: 2px;
      }

      /* Under the swatch, so the browser opens its picker there */
      .picker {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        padding: 0;
        border: 0;
        opacity: 0;
        pointer-events: none;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hac-input-color": HacInputColor;
  }
}
